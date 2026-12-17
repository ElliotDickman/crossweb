export type Direction = 'across' | 'down'
export const symmetries = ['half', 'none', 'horizontal', 'vertical', 'diagonal', 'quarter'] as const
export type Symmetry = (typeof symmetries)[number]
export type Cell = {
  ink?: string
  numberInk?: string
  outline?: boolean
  block: boolean
  token: string
  display: string
  locked: boolean
  circle: boolean
  shade: string
  label: string
}
export type Span = { dir: Direction; at: number[] }
export type Entry = Span & {
  editorial?: { draft: string; note: string; exception: string; privateMark: boolean }
  id: number
  clue: string
  answer: string[]
  locked: boolean
  review: boolean
  refs: number[]
  marks: { start: number; end: number; bold: boolean; italic: boolean }[]
}
export type Project = {
  version: 1
  width: number
  height: number
  title: string
  author: string
  notes: string
  copyright: string
  cells: Cell[]
  entries: Entry[]
  lost: Entry[]
  next: number
  symmetry: Symmetry
  pattern: boolean
}
export const empty = (): Cell => ({
  block: false,
  token: '',
  display: '',
  locked: false,
  circle: false,
  shade: '',
  label: '',
})
export const key = (s: string) => s.normalize('NFKC').toUpperCase()
export const dimensions = (w: number, h: number) =>
  [w, h].every((n) => Number.isInteger(n) && n >= 1 && n <= 51)
export function create(width = 15, height = 15, title = ''): Project {
  if (!dimensions(width, height)) throw RangeError()
  const p: Project = {
    version: 1,
    width,
    height,
    title,
    author: '',
    notes: '',
    copyright: '',
    cells: Array.from({ length: width * height }, empty),
    entries: [],
    lost: [],
    next: 1,
    symmetry: 'half',
    pattern: false,
  }
  reconcile(p, [])
  return p
}
export function scan(p: Project) {
  const { cells, width: w } = p
  const open = (i: number) => cells[i]?.block === false
  const numbers = new Map<number, number>(),
    short = new Set<number>(),
    spans: Span[] = []
  const crossing = cells.map((): Partial<Record<Direction, { slot: number; offset: number }>> => ({}))
  const remaining = new Set<number>()
  for (let i = 0; i < cells.length; i++) {
    if (!open(i)) continue
    remaining.add(i)
    for (const dir of ['across', 'down'] as const) {
      const d = dir === 'across' ? 1 : w
      if ((dir === 'down' || i % w !== 0) && open(i - d)) continue
      const at = [i]
      for (let j = i + d; open(j) && (dir === 'down' || j % w !== 0); j += d) at.push(j)
      if (at.length < 3) at.forEach((k) => short.add(k))
      if (at.length === 1) continue
      if (!numbers.has(i)) numbers.set(i, numbers.size + 1)
      at.forEach((k, offset) => (crossing[k][dir] = { slot: spans.length, offset }))
      spans.push({ dir, at })
    }
  }
  const areas: number[][] = []
  for (const first of remaining) {
    const area = [first]
    remaining.delete(first)
    for (const i of area)
      for (const j of [i - w, i + w, i % w ? i - 1 : -1, (i + 1) % w ? i + 1 : -1])
        if (remaining.delete(j)) area.push(j)
    areas.push(area)
  }
  return { numbers, spans, crossing, short, areas }
}
export function nextIncomplete(p: Project, slot?: number) {
  for (let step = 1; step <= p.entries.length; step++) {
    const entry = p.entries[((slot ?? -1) + step) % p.entries.length]
    const index = entry.at.find((j) => !p.cells[j].token)
    if (index !== undefined) return { index, dir: entry.dir }
  }
}

export function nextGap(p: Project, current: number) {
  const { cells, width } = p
  const blank = (i: number) => cells[i] && !cells[i].block && !cells[i].token
  for (let step = 1; step <= cells.length; step++) {
    const j = (current + step) % cells.length
    if (
      blank(j) &&
      !blank(j - width) &&
      !blank(j + width) &&
      (j % width === 0 || !blank(j - 1)) &&
      (j % width === width - 1 || !blank(j + 1))
    )
      return j
  }
}

export function partners(p: Project, i: number) {
  const w = p.width,
    h = p.height,
    x = i % w,
    y = Math.floor(i / w),
    op = w * h - 1 - i
  switch (p.symmetry) {
    case 'half':
      return [i, op]
    case 'horizontal':
      return [i, (h - 1 - y) * w + x]
    case 'vertical':
      return [i, y * w + w - 1 - x]
    case 'quarter':
      return [i, op, x * w + w - 1 - y, (w - 1 - x) * w + y]
    case 'diagonal':
      return [i, x * w + y]
    default:
      return [i]
  }
}
export function blocks(p: Project, indices: number[], block: boolean) {
  for (const i of indices)
    for (const j of partners(p, i)) {
      const c = p.cells[j]
      c.block = block
      if (block) c.token = c.display = ''
    }
}
const signature = (s: Span) => s.dir + s.at.join(',')
export type Mapping = { to: number[]; swap?: boolean; scope?: Set<number> }
function reconcile(p: Project, old: Entry[], map?: Mapping) {
  const available = new Map<string, Entry>()
  const displaced = new Set(old)
  for (const e of old) {
    let dir = e.dir,
      at = e.at
    if (map) {
      if (map.scope && at.some((i) => map.scope!.has(i)) && !at.every((i) => map.scope!.has(i))) continue
      if (map.swap && at.every((i) => map.scope!.has(i))) dir = dir === 'across' ? 'down' : 'across'
      at = at.map((i) => map.to[i]).sort((a, b) => a - b)
    }
    available.set(signature({ dir, at }), e)
  }
  p.entries = scan(p).spans.map((s) => {
    const e = available.get(signature(s))
    const answer = s.at.map((i) => p.cells[i].token)
    if (!e)
      return { ...s, id: p.next++, answer, clue: '', locked: false, review: false, marks: [], refs: [] }
    displaced.delete(e)
    return {
      ...e,
      ...s,
      answer,
      review: e.review || Boolean(e.clue && answer.some((v, i) => v !== e.answer[i])),
    }
  })
  const referenced = new Set(old.concat(p.lost).flatMap((e) => e.refs))
  for (const e of displaced)
    if (
      e.editorial ||
      e.clue ||
      e.answer.some(Boolean) ||
      e.refs.length ||
      e.marks.length ||
      referenced.has(e.id)
    )
      p.lost.push(e)
}
export type Edit = (draft: Project) => Mapping | void
export class Conflict extends Error {
  index: number
  constructor(index: number) {
    super()
    this.index = index
  }
}
export function protectedAt(p: Project) {
  const set = new Set(p.entries.filter((e) => e.locked).flatMap((e) => e.at))
  p.cells.forEach((c, i) => {
    if (c.locked) set.add(i)
  })
  return set
}
export function edit(before: Project, change: Edit): Project {
  const p = structuredClone(before)
  const mapping = change(p)
  if (
    !dimensions(p.width, p.height) ||
    p.cells.length !== p.width * p.height ||
    (p.width !== p.height && ['diagonal', 'quarter'].includes(p.symmetry))
  )
    throw RangeError()
  const fixed = protectedAt(before)
  if (before.pattern && (before.width !== p.width || before.height !== p.height)) throw new Conflict(0)
  for (let i = 0; i < before.cells.length; i++) {
    const c = before.cells[i],
      j = Math.floor(i / before.width) * p.width + (i % before.width)
    const next = i % before.width < p.width ? p.cells[j] : undefined
    if (before.pattern && next?.block !== c.block) throw new Conflict(i)
    if (c.locked && mapping && !next?.locked) throw new Conflict(i)
    if (
      fixed.has(i) &&
      (!next ||
        next.block !== c.block ||
        next.token !== c.token ||
        next.display !== c.display ||
        (mapping && mapping.to[i] !== j))
    )
      throw new Conflict(i)
  }
  reconcile(p, p.entries, mapping || undefined)
  for (const e of before.entries)
    if (e.locked && !p.entries.some((n) => n.id === e.id)) throw new Conflict(e.at[0])
  return p
}
export function reshape(
  p: Project,
  width: number,
  height: number,
  dx = 0,
  dy = 0,
  row?: number,
  col?: number,
): Mapping {
  if (!dimensions(width, height)) throw RangeError()
  const cells = Array.from({ length: width * height }, empty)
  const to = p.cells.map((cell, i) => {
    let x = i % p.width,
      y = Math.floor(i / p.width)
    if ((row === y && height < p.height) || (col === x && width < p.width)) return -1
    if (row === undefined || y >= row) y += dy
    if (col === undefined || x >= col) x += dx
    if (x < 0 || y < 0 || x >= width || y >= height) return -1
    const j = y * width + x
    cells[j] = cell
    return j
  })
  Object.assign(p, { width, height, cells })
  return { to }
}
export function rectangle(p: Project, a: number, b: number) {
  const w = p.width,
    left = Math.min(a % w, b % w),
    right = Math.max(a % w, b % w)
  return p.cells.flatMap((_, i) =>
    i % w >= left &&
    i % w <= right &&
    Math.floor(i / w) >= Math.floor(Math.min(a, b) / w) &&
    Math.floor(i / w) <= Math.floor(Math.max(a, b) / w)
      ? [i]
      : [],
  )
}
export type Operation = 'move' | 'rotate' | 'flipX' | 'flipY' | 'copy'
export function region(
  p: Project,
  indices: number[],
  op: Operation,
  target: number,
  source = p,
): Mapping | void {
  const xs = indices.map((i) => i % source.width),
    ys = indices.map((i) => Math.floor(i / source.width))
  const left = Math.min(...xs),
    top = Math.min(...ys),
    w = Math.max(...xs) - left,
    h = Math.max(...ys) - top
  const to = p.cells.map((_, i) => i)
  const originals = indices.map((i) => ({ ...source.cells[i] }))
  if (op !== 'copy') for (const i of indices) p.cells[i] = empty()
  const dest = new Set<number>()
  indices.forEach((i, k) => {
    const x = xs[k] - left,
      y = ys[k] - top
    const col = (target % p.width) + (op === 'rotate' ? h - y : op === 'flipX' ? w - x : x)
    const row = Math.floor(target / p.width) + (op === 'rotate' ? x : op === 'flipY' ? h - y : y)
    const j = row * p.width + col
    if (col >= p.width || j >= p.cells.length) throw RangeError()
    dest.add(j)
    const c = originals[k]
    c.locked = p.cells[j].locked
    p.cells[j] = c
    if (op !== 'copy') to[i] = j
  })
  if (op === 'copy') return
  const scope = new Set(indices)
  for (const i of dest) if (!scope.has(i)) to[i] = -1
  return { to, scope, swap: op === 'rotate' }
}
export function copyText(p: Project, indices: number[]) {
  const selected = new Set(indices),
    x = indices.map((i) => i % p.width)
  const left = Math.min(...x),
    right = Math.max(...x)
  const lines: string[] = []
  for (
    let y = Math.floor(Math.min(...indices) / p.width);
    y <= Math.floor(Math.max(...indices) / p.width);
    y++
  ) {
    let line = ''
    for (let j = y * p.width + left; j <= y * p.width + right; j++) {
      const c = p.cells[j]
      line += !selected.has(j) ? ' ' : c.block ? '#' : c.token || '.'
    }
    lines.push(line)
  }
  return lines.join('\n')
}
export function paste(p: Project, start: number, dir: Direction, text: string) {
  const lines = text.replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n')
  lines.forEach((line, y) =>
    Array.from(line).forEach((v, x) => {
      const down = lines.length === 1 && dir === 'down'
      const i = start + (y + (down ? x : 0)) * p.width + (down ? 0 : x)
      if ((!down && (start % p.width) + x >= p.width) || !p.cells[i] || p.cells[i].block)
        throw RangeError()
      p.cells[i].token = /[. ]/.test(v) ? '' : v
      p.cells[i].display = ''
    }),
  )
}
