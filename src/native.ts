import { create, dimensions, empty, scan, symmetries, type Entry, type Project } from './model.ts'
export const limit = 8 * 1024 * 1024
const check = (ok: unknown) => {
  if (!ok) throw TypeError()
}
function shape(value: Record<string, unknown>, sample: Record<string, unknown>) {
  check(Object.keys(value).length === Object.keys(sample).length)
  for (const [k, v] of Object.entries(sample)) {
    check(Object.hasOwn(value, k) && typeof value[k] === typeof v)
    if (Array.isArray(v)) check(Array.isArray(value[k]))
  }
}
function validate(e: Entry) {
  const { editorial, ...entry } = e
  if (editorial !== undefined)
    shape(editorial, { draft: '', note: '', exception: '', privateMark: false })
  shape(entry, { ...createEntry, at: [], answer: [], refs: [], marks: [] })
  check(
    ['across', 'down'].includes(e.dir) &&
      e.at.length >= 2 &&
      e.at.length <= 51 &&
      e.at.length === e.answer.length,
  )
  check(
    e.at.every((i) => Number.isInteger(i) && i >= 0 && i < 2601) &&
      e.answer.every((v) => typeof v === 'string'),
  )
  for (const m of e.marks) {
    shape(m, { start: 0, end: 0, bold: false, italic: false })
    check(
      Number.isInteger(m.start) &&
        Number.isInteger(m.end) &&
        m.start >= 0 &&
        m.end <= e.clue.length &&
        m.start < m.end,
    )
  }
}
const createEntry = create(2, 2).entries[0]
export function decode(raw: string): Project {
  check(raw.length <= limit && new Blob([raw]).size <= limit)
  const p: Project = JSON.parse(raw)
  shape(p, create(1, 1))
  check(p.version === 1 && dimensions(p.width, p.height) && p.cells.length === p.width * p.height)
  check(
    symmetries.includes(p.symmetry) &&
      (p.width === p.height || !['quarter', 'diagonal'].includes(p.symmetry)),
  )
  for (const c of p.cells) {
    const { ink, numberInk, outline, ...record } = c
    shape(record, empty())
    for (const color of [ink, numberInk])
      check(color === undefined || (typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color)))
    check(outline === undefined || typeof outline === 'boolean')
    check(!c.shade || /^#[0-9a-f]{6}$/i.test(c.shade))
    check(!c.block || (!c.token && !c.display))
  }
  const { spans } = scan(p)
  check(p.entries.length === spans.length)
  const ids = new Set<number>()
  check(Number.isSafeInteger(p.next) && p.next > 0)
  for (const e of [...p.entries, ...p.lost]) {
    validate(e)
    check(Number.isSafeInteger(e.id) && e.id > 0 && e.id < p.next && !ids.has(e.id))
    ids.add(e.id)
  }
  for (const e of [...p.entries, ...p.lost]) check(e.refs.every((id) => ids.has(id)))
  p.entries.forEach((e, i) => {
    const s = spans[i]
    check(
      e.dir === s.dir &&
        e.at.length === s.at.length &&
        s.at.every((n, k) => e.at[k] === n && p.cells[n].token === e.answer[k]),
    )
  })
  return p
}
export function download(p: Project) {
  saveFile(
    new Blob([JSON.stringify(p)], { type: 'application/json' }),
    (p.title || 'crossweb') + '.crossweb',
  )
}
export function saveFile(data: Blob, filename: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(data)
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
