import { create, edit, scan, type Project, type Entry } from './model.ts'
import { t } from './text.ts'
import { limit } from './native.ts'
const ns = 'http://crossword.info/xml/rectangular-puzzle'
function check(ok: unknown) {
  if (!ok) throw TypeError()
}
const children = (e: Element, k: string) => Array.from(e.children).filter((a) => a.localName === k)
function one(e: Element, k: string) {
  const found = children(e, k)
  check(found.length === 1)
  return found[0]
}
const attr = (e: Element, k: string) => e.getAttribute(k) ?? ''
function range(s: string, max: number) {
  check(/^\d{1,2}(-\d{1,2})?$/.test(s))
  const [a, b = a] = s.split('-').map(Number)
  check(a >= 1 && b <= max && a <= b)
  return Array.from({ length: b - a + 1 }, (_, i) => i + a - 1)
}
export function readXml(raw: string) {
  check(raw.length <= limit && !/<!\s*(doctype|entity)|<\?xml-stylesheet/i.test(raw))
  const doc = new DOMParser().parseFromString(raw, 'application/xml')
  let root: Element = doc.documentElement
  if (root.localName === 'crossword-compiler-applet') root = one(root, 'rectangular-puzzle')
  check(root.localName === 'rectangular-puzzle' && root.namespaceURI === ns)
  const extra = new Set<string>()
  const known = [
    'metadata',
    'creator',
    'title',
    'copyright',
    'description',
    'crossword',
    'grid',
    'cell',
    'word',
    'cells',
    'clues',
    'clue',
    'b',
    'i',
    'span',
    'br',
  ]
  let count = 0
  for (const node of root.getElementsByTagName('*')) {
    check(
      ++count <= 40000 &&
        node.namespaceURI === ns &&
        !['script', 'style', 'svg', 'iframe', 'object'].includes(node.localName),
    )
    let depth = 0
    for (let parent = node.parentElement; parent; parent = parent.parentElement) check(++depth < 24)
    if (!known.includes(node.localName) && node.textContent) extra.add(node.localName)
    for (const a of node.attributes) {
      check(!/^on|href|url|src/i.test(a.name))
      if (
        ![
          'xmlns',
          'x',
          'y',
          'width',
          'height',
          'solution',
          'number',
          'background-shape',
          'background-color',
          'type',
          'word',
          'id',
        ].includes(a.name)
      )
        extra.add(a.name)
    }
  }
  const crossword = one(root, 'crossword'),
    grid = one(crossword, 'grid')
  const w = Number(attr(grid, 'width')),
    h = Number(attr(grid, 'height'))
  const base = create(w, h)
  const seen = new Set<number>()
  const p = edit(base, (d) => {
    for (const el of children(grid, 'cell')) {
      const x = Number(attr(el, 'x')),
        y = Number(attr(el, 'y')),
        j = (y - 1) * w + x - 1
      check(
        Number.isInteger(x) &&
          x >= 1 &&
          x <= w &&
          Number.isInteger(y) &&
          y >= 1 &&
          y <= h &&
          !seen.has(j),
      )
      seen.add(j)
      const c = d.cells[j],
        kind = attr(el, 'type')
      check(['', 'letter', 'block'].includes(kind))
      c.block = kind === 'block'
      c.token = attr(el, 'solution')
      check(c.block ? !c.token : el.hasAttribute('solution'))
      c.shade = attr(el, 'background-color')
      check(!c.shade || /^#[\da-f]{6}$/i.test(c.shade))
      c.circle = attr(el, 'background-shape') === 'circle'
      c.label = attr(el, 'number')
    }
    check(seen.size === w * h)
  })
  const numbers = scan(p).numbers
  p.cells.forEach((c, i) => {
    if (c.label === String(numbers.get(i))) c.label = ''
  })
  const metadata = children(root, 'metadata')[0]
  if (metadata)
    for (const k of ['title', 'author', 'copyright', 'notes'] as const) {
      const field = k === 'author' ? 'creator' : k === 'notes' ? 'description' : k
      p[k] = children(metadata, field)[0]?.textContent ?? ''
    }
  const words = new Map<string, Entry[]>()
  const spans = new Map(p.entries.map((e) => [e.at.join(','), e]))
  for (const word of children(crossword, 'word')) {
    const id = attr(word, 'id')
    check(/^\d+$/.test(id) && !words.has(id))
    const parts = word.children.length ? children(word, 'cells') : [word]
    check(parts.length > 0 && parts.length <= p.entries.length)
    const entries = parts.map((part) => {
      const xs = range(attr(part, 'x'), w),
        ys = range(attr(part, 'y'), h)
      check(xs.length === 1 || ys.length === 1)
      const e = spans.get(ys.flatMap((y) => xs.map((x) => y * w + x)).join(','))
      if (!e) throw TypeError()
      return e
    })
    words.set(id, entries)
  }
  const used = new Set<number>()
  for (const group of children(crossword, 'clues'))
    for (const clue of children(group, 'clue')) {
      const records = words.get(attr(clue, 'word'))
      const link = Number(attr(clue, 'is-link'))
      const e = records?.[link]
      if (!e || !records || used.has(e.id)) throw TypeError()
      used.add(e.id)
      if (!link) e.refs = records.slice(1).map((a) => a.id)
      function append(node: Node, bold = false, italic = false) {
        if (node.nodeType === 3 || node.nodeType === 4) {
          const start = e!.clue.length
          e!.clue += node.textContent
          if (bold || italic) e!.marks.push({ start, end: e!.clue.length, bold, italic })
        } else if (node instanceof Element) {
          if (node.localName === 'br') e!.clue += '\n'
          else
            node.childNodes.forEach((n) =>
              append(n, bold || node.localName === 'b', italic || node.localName === 'i'),
            )
        }
      }
      append(clue)
    }
  return { project: p, extras: [...extra] }
}
function esc(s: string) {
  check(!/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(s))
  return s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll('\r', '&#13;')
    .replaceAll('\n', '&#10;')
    .replaceAll('\t', '&#9;')
}
function rich(e: Entry) {
  let pos = 0,
    out = ''
  for (const m of e.marks) {
    check(m.start >= pos)
    out += esc(e.clue.slice(pos, m.start))
    let s = esc(e.clue.slice(m.start, m.end))
    if (m.bold) s = '<b>' + s + '</b>'
    if (m.italic) s = '<i>' + s + '</i>'
    out += s
    pos = m.end
  }
  return out + esc(e.clue.slice(pos))
}
export function writeXml(p: Project) {
  const w = p.width,
    numbers = scan(p).numbers
  const x = (i: number) => (i % w) + 1,
    y = (i: number) => Math.floor(i / w) + 1
  const cells = p.cells
    .map((c, i) => {
      const n = c.label || numbers.get(i)
      return (
        '<cell x="' +
        x(i) +
        '" y="' +
        y(i) +
        '" ' +
        (c.block ? 'type="block"' : 'solution="' + esc(c.token.toUpperCase()) + '"') +
        (n ? ' number="' + esc(String(n)) + '"' : '') +
        (c.circle ? ' background-shape="circle"' : '') +
        (c.shade ? ' background-color="' + esc(c.shade) + '"' : '') +
        '/>'
      )
    })
    .join('')
  const words = p.entries
    .map((e) => {
      const a = e.at[0],
        b = e.at.at(-1)!
      return (
        '<word id="' +
        e.id +
        '" x="' +
        x(a) +
        (x(a) === x(b) ? '' : '-' + x(b)) +
        '" y="' +
        y(a) +
        (y(a) === y(b) ? '' : '-' + y(b)) +
        '"/>'
      )
    })
    .join('')
  const clues = (['across', 'down'] as const)
    .map((dir) => {
      const group = p.entries.filter((e) => e.dir === dir)
      return group.length
        ? '<clues><title>' +
            t[dir] +
            '</title>' +
            group
              .map(
                (e) =>
                  '<clue word="' +
                  e.id +
                  '" number="' +
                  esc(p.cells[e.at[0]].label || String(numbers.get(e.at[0]))) +
                  '">' +
                  rich(e) +
                  '</clue>',
              )
              .join('') +
            '</clues>'
        : ''
    })
    .join('')
  check(words)
  return (
    '<?xml version="1.0" encoding="UTF-8"?><rectangular-puzzle xmlns="' +
    ns +
    '"><metadata><title>' +
    esc(p.title) +
    '</title><created/><creator>' +
    esc(p.author) +
    '</creator><editor/><rights/><copyright>' +
    esc(p.copyright) +
    '</copyright><publisher/><identifier/><description>' +
    esc(p.notes) +
    '</description></metadata><crossword><grid width="' +
    w +
    '" height="' +
    p.height +
    '">' +
    cells +
    '</grid>' +
    words +
    clues +
    '</crossword></rectangular-puzzle>'
  )
}
