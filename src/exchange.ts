import { type Project, scan } from './model.ts'
import { decode, limit, saveFile } from './native.ts'
import { readPuz, writePuz } from './puz.ts'
import { readXml, writeXml } from './xml.ts'
import { t } from './text.ts'
export async function readFile(file: File) {
  if (file.size > limit) throw RangeError()
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (/\.puz$/i.test(file.name) || String.fromCharCode(...bytes.slice(2, 8)) === 'ACROSS') {
    const r = readPuz(bytes)
    return { project: r.project, warnings: [...r.extras, ...(r.progress ? [t.progress] : [])] }
  }
  const raw = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  if (raw.trimStart().startsWith('<')) {
    const r = readXml(raw)
    return { project: r.project, warnings: r.extras }
  }
  return { project: decode(raw), warnings: [] }
}
export function losses(p: Project, puz: boolean) {
  const omitted: string[] = [],
    blocked: string[] = []
  function add(label: string, positions: string[], block = false) {
    if (positions.length)
      (block ? blocked : omitted).push(label + ' (' + positions.length + ') · ' + positions.join(', '))
  }
  const cells = (pred: (c: Project['cells'][number]) => boolean) =>
    p.cells.flatMap((c, i) =>
      pred(c) ? [t.position(Math.floor(i / p.width) + 1, (i % p.width) + 1)] : [],
    )
  const numbers = scan(p).numbers
  const entries = (pred: (e: Project['entries'][number]) => boolean) =>
    p.entries.flatMap((e) => (pred(e) ? [numbers.get(e.at[0]) + ' ' + t[e.dir]] : []))
  add(
    t.lock,
    cells((c) => c.locked),
  )
  add(
    t.lockEntry,
    entries((e) => e.locked),
  )
  add(
    t.links,
    entries((e) => !!e.refs.length),
  )
  add(
    t.review,
    entries((e) => e.review),
  )
  add(
    t.lost,
    p.lost.map((e) => '#' + e.id),
  )
  add(
    t.privateData,
    entries((e) => !!e.editorial),
  )
  add(
    t.style,
    cells((c) => !!(c.ink || c.numberInk || c.outline)),
  )
  if (p.pattern || p.symmetry !== 'half')
    omitted.push(t.settings + ' · ' + t[p.symmetry] + (p.pattern ? ' · ' + t.lockedPattern : ''))
  if (puz) {
    add(
      t.blanks,
      cells((c) => !c.block && !c.token),
      true,
    )
    add(
      t.formatting,
      entries((e) => !!e.marks.length),
    )
    add(
      t.style,
      cells((c) => !!c.shade || !!c.label),
    )
    const invalid = (s: string) => /[^\x01-\xff]/.test(s)
    add(
      t.unsupported,
      cells(
        (c) =>
          invalid((c.token + c.display).toUpperCase()) ||
          c.display.toUpperCase().length > 1 ||
          /[;\r\n]/.test(c.token) ||
          /^[.-]$/.test(c.display || c.token[0] || ''),
      ),
      true,
    )
    add(
      t.unsupported,
      entries((e) => invalid(e.clue)),
      true,
    )
    add(
      t.unsupported,
      (['title', 'author', 'notes', 'copyright'] as const).filter((k) => invalid(p[k])).map((k) => t[k]),
      true,
    )
  } else
    add(
      t.overrides,
      cells((c) => !!c.display),
    )
  return { omitted, blocked }
}
export function publish(p: Project, puz: boolean) {
  if (losses(p, puz).blocked.length) throw RangeError()
  const data = puz ? new Blob([writePuz(p)]) : new Blob([writeXml(p)], { type: 'application/xml' })
  if (data.size > limit) throw RangeError()
  saveFile(data, (p.title || 'crossweb') + (puz ? '.puz' : '.ccxml'))
}
