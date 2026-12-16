import { buildIndex, matches, type Library, type Index } from './words'
import { decisions, fit, type Plan, type Outcome } from './fill'
import type { Project } from './model'
import { t } from './text'
export type Request = {
  action?: 'pause' | 'resume'
  id: number
  revision: number
  library?: Library
  p: Project
  plan: Plan
  mode: string
  query: string
  supported: boolean
  shorter: boolean
  sort: string
  page: number
}
let index: Index,
  revision = -1
let active:
  { id: number; revision: number; run: Generator<number, Outcome>; paused: boolean } | undefined
function advance(task: NonNullable<typeof active>) {
  if (active !== task || task.paused) return
  const { id, revision, run } = task
  try {
    const start = performance.now()
    let step = run.next()
    while (!step.done && performance.now() - start < 12) step = run.next()
    if (step.done) {
      active = undefined
      postMessage({ id, revision, ...step.value })
      return
    }
    postMessage({ id, revision, nodes: step.value })
    setTimeout(() => advance(task), 0)
  } catch {
    active = undefined
    postMessage({ id, revision, status: 'invalid', items: [], nodes: 0 })
  }
}
self.onmessage = ({ data: r }: { data: Request }) => {
  const { id, p, mode, plan } = r
  if (r.action) {
    if (!active || active.id !== id || active.revision !== r.revision) return
    if (r.action === 'pause') {
      active.paused = true
      postMessage({ id, revision, paused: true })
    } else if (active.paused) {
      active.paused = false
      advance(active)
    }
    return
  }
  active = undefined
  function send(result: Partial<Outcome>) {
    postMessage({ id, revision: r.revision, ...result })
  }
  try {
    if (r.library) {
      index = buildIndex(r.library, t.personal)
      revision = r.revision
    }
    if (!index || revision !== r.revision) throw RangeError()
    if (mode === 'search') {
      const rows = matches(index, r.query || '*', plan.filter)
      if (r.sort === 'alphabet') rows.sort((a, b) => a.key.localeCompare(b.key))
      send({
        status: 'complete',
        nodes: rows.length,
        items: rows
          .slice(r.page * 50, r.page * 50 + 50)
          .map((entry) => ({ entry, tokens: [], score: entry.score, weakest: entry.score })),
      })
    } else if (mode === 'find') {
      const items = fit(index, p, plan, r.supported, r.shorter)
      if (r.sort === 'alphabet') items.sort((a, b) => a.entry!.key.localeCompare(b.entry!.key))
      if (r.sort === 'flexibility')
        items.sort((a, b) => Math.min(...b.support!) - Math.min(...a.support!))
      send({
        status: 'complete',
        nodes: items.length,
        items: items.slice(r.page * 50, r.page * 50 + 50),
      })
    } else {
      active = { id, revision, run: decisions(index, p, plan), paused: false }
      const task = active
      setTimeout(() => advance(task), 0)
    }
  } catch {
    send({ status: 'invalid', items: [], nodes: 0 })
  }
}
