import { type Entry, type Direction, type Project, protectedAt, scan } from './model.ts'
import { normalize } from './words.ts'
export type Theme = { phrase: string; letters: string; partner: string; dir: Direction; id?: number }
export type Arrangement = { entries: Entry[]; tokens: string[] }
export function arrange(p: Project, tray: Theme[]) {
  const results: Arrangement[] = []
  const fixed = protectedAt(p),
    n = p.cells.length
  const starts = new Map(p.entries.map((e) => [e.dir + e.at[0], e]))
  let budget = 20000
  function visit(k: number, entries: Entry[], tokens: string[], after: number) {
    if (--budget < 0 || results.length >= 25) return
    if (k === tray.length) {
      results.push({ entries, tokens })
      return
    }
    const theme = tray[k]
    for (const a of p.entries) {
      if (--budget < 0 || results.length >= 25) return
      if (
        a.dir !== theme.dir ||
        a.at[0] <= after ||
        (theme.id && a.id !== theme.id) ||
        entries.includes(a)
      )
        continue
      const b = theme.partner ? starts.get(a.dir + (n - 1 - a.at.at(-1)!)) : undefined
      if (theme.partner && (!b || b === a || entries.includes(b) || a.at.length !== b.at.length))
        continue
      const next = tokens.slice()
      function write(e: Entry, phrase: string) {
        const letters = normalize(phrase).match(/\[[A-Z0-9]+\]|[A-Z0-9]/g) ?? []
        if (letters.join('') !== normalize(phrase) || letters.length !== e.at.length) return false
        return e.at.every((i, j) => {
          const token = letters[j].replace(/[\[\]]/g, '')
          if (next[i]) return normalize(next[i]) === token
          if (fixed.has(i)) return false
          next[i] = token
          return true
        })
      }
      if (write(a, theme.letters) && (!b || write(b, theme.partner)))
        visit(k + 1, [...entries, a, ...(b ? [b] : [])], next, a.at[0])
    }
  }
  if (tray.length && tray.length <= 50)
    visit(
      0,
      [],
      p.cells.map((c) => c.token),
      -1,
    )
  return { results, limited: budget <= 0 || results.length >= 25 }
}
export function placeTheme(p: Project, choice: Arrangement) {
  choice.tokens.forEach((v, i) => {
    p.cells[i].token = v
  })
  for (const e of choice.entries) p.entries.find((a) => a.id === e.id)!.locked = true
}
export function statistics(p: Project) {
  const { crossing } = scan(p),
    lengths = new Map<number, number>()
  for (const e of p.entries) lengths.set(e.at.length, (lengths.get(e.at.length) ?? 0) + 1)
  const used = new Set(normalize(p.cells.map((c) => c.token).join('')))
  return {
    lengths: [...lengths].sort(([a], [b]) => a - b),
    missing: [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].filter((l) => !used.has(l)).join(''),
    blocks: p.cells.filter((c) => c.block).length,
    checked: crossing.filter((x) => x.across && x.down).length,
  }
}
