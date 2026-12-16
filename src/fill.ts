import { protectedAt, scan, edit, blocks, type Project, type Entry } from './model.ts'
import { matches, normalize, type Candidate, type Index, type Filter } from './words.ts'
export type Plan = {
  filter: Filter
  repeats: boolean
  scope: number[]
  replace: boolean
  seed: number
  budget: number
  slot: number
  solutions: number
  fragment: number
}
export type Proposal = {
  tokens: string[]
  score: number
  weakest: number
  entry?: Candidate
  support?: number[]
  block?: number
}
export type Outcome = {
  status: 'complete' | 'impossible' | 'timeout' | 'conflict' | 'invalid'
  items: Proposal[]
  nodes: number
  dead?: number
}
export function baseTokens(p: Project, plan: Plan) {
  const fixed = protectedAt(p),
    scope = new Set(plan.scope)
  return p.cells.map((c, i) => (plan.replace && scope.has(i) && !fixed.has(i) ? '' : c.token))
}
export function pattern(a: Entry, tokens: string[]) {
  return a.at.map((i) => (tokens[i] ? normalize(tokens[i]) : '?')).join('')
}
function place(a: Entry, word: string, tokens: string[]) {
  const next = tokens.slice()
  let j = 0
  for (const i of a.at) {
    const token = normalize(next[i]) || word[j]
    if (!token || !word.startsWith(token, j)) throw RangeError()
    if (!next[i]) next[i] = token
    j += token.length
  }
  if (j !== word.length) throw RangeError()
  return next
}
function compatible(k: string, used: Set<string>, plan: Plan) {
  if (!plan.repeats && used.has(k)) return false
  if (plan.fragment > 0)
    for (let j = 0; j + plan.fragment <= k.length; j++)
      for (const other of used) if (other.includes(k.slice(j, j + plan.fragment))) return false
  return true
}
export function fit(index: Index, p: Project, plan: Plan, supported: boolean, shorter = false) {
  const e = p.entries[plan.slot],
    fixed = protectedAt(p)
  const tokens = baseTokens(p, plan)
  const options: Proposal[] = []
  const lengths = shorter ? e.at.slice(3).map((_, i) => i + 3) : [e.at.length]
  for (const length of lengths) {
    let grid = p
    const block = e.at[length]
    if (shorter) {
      try {
        grid = edit(p, (d) => blocks(d, [block], true))
      } catch {
        continue
      }
      if (grid.cells.some((c, i) => c.block && !p.cells[i].block && tokens[i])) continue
    }
    const a = grid.entries.find((a) => a.dir === e.dir && a.at[0] === e.at[0] && a.at.length === length)
    if (!a || a.at.some((i) => fixed.has(i) && !tokens[i])) continue
    const cross = scan(grid).crossing
    const others = a.at
      .map((i) => cross[i][a.dir === 'across' ? 'down' : 'across'])
      .map((x) => x && grid.entries[x.slot])
    const cache = new Map<string, number>()
    const used = new Set(
      grid.entries.filter((x) => x !== a && x.at.every((i) => tokens[i])).map((x) => pattern(x, tokens)),
    )
    for (const entry of matches(index, pattern(a, tokens), plan.filter)) {
      if (!compatible(entry.key, used, plan)) continue
      const next = place(a, entry.key, tokens)
      const support = others.map((b) => {
        if (!b) return 0
        const s = pattern(b, next)
        if (!cache.has(s)) cache.set(s, matches(index, s, plan.filter).length)
        return cache.get(s)!
      })
      if (supported && support.some((n, j) => others[j] && !n)) continue
      options.push({ entry, support, block, tokens: next, score: entry.score, weakest: entry.score })
      if (options.length === 200) break
    }
  }
  return options
}
export function solve(index: Index, p: Project, plan: Plan): Outcome {
  const run = decisions(index, p, plan)
  let step = run.next()
  while (!step.done) step = run.next()
  return step.value
}
// Yield only at safe decision boundaries. A suspended generator owns the full
// stack, domains, partial solutions and deterministic tie-breaking state.
export function* decisions(index: Index, p: Project, plan: Plan): Generator<number, Outcome> {
  let start = performance.now()
  const fixed = protectedAt(p),
    scope = new Set(plan.scope)
  const editable = (i: number) => scope.has(i) && !fixed.has(i) && !p.cells[i].block
  const original = baseTokens(p, plan)
  const slots = p.entries.filter((a) => a.at.some((i) => editable(i) && !original[i]))
  const used = new Set<string>()
  const result: Outcome = { status: 'impossible', items: [], nodes: 0 }
  for (const a of p.entries)
    if (a.at.every((i) => original[i])) {
      const k = pattern(a, original)
      if (!compatible(k, used, plan)) return { ...result, status: 'conflict', dead: a.at[0] }
      used.add(k)
    }
  const target = p.cells.flatMap((c, i) => (!c.block && scope.has(i) && !original[i] ? [i] : []))
  if (target.some((i) => fixed.has(i) || !slots.some((a) => a.at.includes(i))))
    return { ...result, status: 'conflict' }
  let seed = plan.seed >>> 0
  const cache = new Map<string, Candidate[]>()
  function candidates(s: string) {
    let list = cache.get(s)
    if (!list) {
      list = matches(index, s, plan.filter)
      if (plan.seed)
        for (let i = 1; i < list.length; i++) {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
          const j = seed % (i + 1)
          if (list[j].score === list[i].score) [list[j], list[i]] = [list[i], list[j]]
        }
      if (cache.size < 10000) cache.set(s, list)
    }
    return list
  }
  function verify(tokens: string[]) {
    if (target.some((i) => !tokens[i]) || tokens.some((v, i) => !editable(i) && v !== original[i]))
      return
    const seen = new Set(used),
      scores: number[] = []
    for (const a of slots) {
      const s = pattern(a, tokens)
      if (s.includes('?')) {
        if (!candidates(s).length) return
        continue
      }
      const row = index.all.get(s)
      if (!row || !compatible(s, seen, plan) || !candidates(s).length) return
      seen.add(s)
      scores.push(row.score)
    }
    result.items.push({
      tokens,
      score: scores.reduce((a, b) => a + b, 0),
      weakest: scores.length ? Math.min(...scores) : 0,
    })
    result.status = 'complete'
  }
  function* search(tokens: string[]): Generator<number, void> {
    if (result.items.length >= plan.solutions || String(result.status) === 'timeout') return
    if (performance.now() - start >= plan.budget) {
      result.status = 'timeout'
      return
    }
    const before = performance.now()
    yield ++result.nodes
    start += performance.now() - before
    const seen = new Set(used)
    const active: Entry[] = []
    for (const a of slots) {
      const s = pattern(a, tokens)
      if (!s.includes('?')) {
        if (!compatible(s, seen, plan) || !candidates(s).length) {
          result.dead ??= a.at[0]
          return
        }
        seen.add(s)
      } else if (a.at.some((i) => editable(i) && !tokens[i])) active.push(a)
      else if (!candidates(s).length) return
    }
    if (!active.length) {
      verify(tokens)
      return
    }
    const domains = new Map<Entry, Candidate[]>()
    const edges = new Map<number, { entry: Entry; offset: number }[]>()
    let choice: Entry | undefined,
      list: Candidate[] = []
    for (const a of active) {
      const full = a.at.every((i) => tokens[i] || editable(i))
      const options = candidates(pattern(a, tokens)).filter(
        (r) => !full || compatible(r.key, seen, plan),
      )
      if (!options.length) {
        result.dead ??= a.at[0]
        return
      }
      domains.set(a, options)
      let offset = 0
      for (const i of a.at) {
        if (!tokens[i] && editable(i)) {
          if (!edges.has(i)) edges.set(i, [])
          edges.get(i)!.push({ entry: a, offset })
        }
        offset += normalize(tokens[i]).length || 1
      }
    }
    // Propagate until every shared position has support on both sides.
    let changed = true
    while (changed) {
      changed = false
      for (const [i, edge] of edges) {
        if (edge.length !== 2) continue
        for (const side of [0, 1]) {
          const x = edge[side],
            y = edge[1 - side]
          const allowed = new Set(domains.get(y.entry)!.map((r) => r.key[y.offset]))
          const list = domains.get(x.entry)!
          const filtered = list.filter((r) => allowed.has(r.key[x.offset]))
          if (!filtered.length) {
            result.dead ??= i
            return
          }
          if (filtered.length !== list.length) {
            domains.set(x.entry, filtered)
            changed = true
          }
          if (performance.now() - start >= plan.budget) {
            result.status = 'timeout'
            return
          }
        }
      }
    }
    for (const [a, options] of domains) {
      if (
        !choice ||
        options.length < list.length ||
        (options.length === list.length && a === p.entries[plan.slot])
      ) {
        choice = a
        list = options
      }
    }
    const tried = new Set<string>()
    for (const r of list) {
      if (result.items.length >= plan.solutions || String(result.status) === 'timeout') break
      const next = place(choice!, r.key, tokens)
      for (const i of choice!.at) if (!editable(i)) next[i] = tokens[i]
      const signature = choice!.at.map((i) => next[i]).join('|')
      if (!tried.has(signature)) {
        tried.add(signature)
        yield* search(next)
      }
    }
  }
  yield* search(original)
  result.items.sort((a, b) => b.weakest - a.weakest || b.score - a.score)
  return result
}
