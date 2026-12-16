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
