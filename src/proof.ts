import { type Project, type Entry, scan, partners } from './model.ts'
import { normalize } from './words.ts'
import { t } from './text.ts'
export function proof(p: Project) {
  const grid = scan(p),
    issues: { label: string; i: number; entry?: Entry }[] = []
  const seen = new Set<string>(),
    ids = new Set(p.entries.map((e) => e.id))
  for (const area of grid.areas.slice(1)) issues.push({ label: t.disconnected, i: area[0] })
  p.cells.forEach((c, i) => {
    if (partners(p, i).some((j) => c.block !== p.cells[j].block)) issues.push({ label: t.mismatch, i })
    if (c.block) return
    if (!c.token) issues.push({ label: t.unfilled, i })
    if (grid.short.has(i)) issues.push({ label: t.short, i })
    const x = grid.crossing[i]
    if (!x.across || !x.down) issues.push({ label: x.across || x.down ? t.unchecked : t.isolated, i })
  })
  for (const e of p.entries) {
    const add = (label: string) => issues.push({ label, i: e.at[0], entry: e })
    if (e.refs.some((id) => !ids.has(id))) add(t.unresolved)
    if (e.review) add(t.review)
    if (!e.clue) add(t.missingClue)
    if (!e.editorial?.exception && /\b\d+\s*[- ]?(across|down)\b/i.test(e.clue)) add(t.literal)
    if (e.answer.some((v) => !v)) continue
    const answer = normalize(e.answer.join(''))
    if (!e.editorial?.exception) {
      if (seen.has(answer)) add(t.duplicateAnswer)
      if (answer.length >= 3 && normalize(e.clue).includes(answer)) add(t.leak)
    }
    seen.add(answer)
  }
  return issues
}
export function references(p: Project, e: Entry, name: (a: Entry) => string) {
  return e.refs
    .map((id) => {
      const a = p.entries.find((x) => x.id === id)
      return a ? name(a) : t.unresolved
    })
    .join(', ')
}
export function clueChanges(p: Project, find: string, replacement: string, table: string) {
  const updates = new Map<number, string>(),
    unmatched: number[] = []
  if (table) {
    const numbers = scan(p).numbers
    const byName = new Map(
      p.entries.map((e) => [
        String(p.cells[e.at[0]].label || numbers.get(e.at[0])) + e.dir[0].toUpperCase(),
        e,
      ]),
    )
    table.split(/\r?\n/).forEach((line, i) => {
      if (!line) return
      const j = line.indexOf('\t'),
        e = byName.get(line.slice(0, j))
      if (j < 1 || !e || updates.has(e.id)) {
        unmatched.push(i + 1)
        return
      }
      updates.set(e.id, line.slice(j + 1))
    })
  } else if (find)
    for (const e of p.entries) {
      if (!e.clue.includes(find)) continue
      const parts = e.clue.split(find)
      if (parts.length * replacement.length > 1000000) throw RangeError()
      updates.set(e.id, parts.join(replacement))
    }
  return { updates, unmatched }
}
export function replaceClues(p: Project, updates: Map<number, string>) {
  for (const e of p.entries)
    if (updates.has(e.id) && updates.get(e.id) !== e.clue) {
      if (e.clue) p.lost.push({ ...e, id: p.next++, locked: false })
      e.clue = updates.get(e.id)!
      e.marks = []
      e.review = true
    }
}
