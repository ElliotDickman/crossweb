import { buildIndex, matches, type Library, type Index } from './words'
import { solve, fit, type Plan, type Outcome } from './fill'
import type { Project } from './model'
import { t } from './text'
export type Request = {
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
self.onmessage = ({ data: r }: { data: Request }) => {
  const { id, p, mode, plan } = r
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
    } else send(solve(index, p, plan, (nodes) => send({ nodes })))
  } catch {
    send({ status: 'invalid', items: [], nodes: 0 })
  }
}
