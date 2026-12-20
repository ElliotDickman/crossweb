import { darkShade } from './cellPaint.ts'
import { submissionClues } from './submission.ts'
import { PDFDocument, StandardFonts, rgb, type PDFPage, type PDFFont } from 'pdf-lib'
import fontkit from '@pdf-lib/fontkit'
import { scan, type Project } from './model.ts'
import { fields, initial, authorFields, type Output } from './printSettings.ts'
import { references } from './proof.ts'
import { t } from './text.ts'
export async function render(p: Project, options: Output, files: Uint8Array[]) {
  const { format, contact } = options
  const nyt = format === 'nyt'
  const s = nyt
    ? { ...initial, margin: 36, pdfTitle: false, anonymous: options.settings.anonymous }
    : options.settings
  const doc = await PDFDocument.create({ updateMetadata: false })
  doc.registerFontkit(fontkit)
  const fonts = nyt
    ? [
        StandardFonts.TimesRoman,
        StandardFonts.TimesRomanBold,
        StandardFonts.TimesRomanItalic,
        StandardFonts.TimesRomanBoldItalic,
      ].map((f) => doc.embedStandardFont(f))
    : await Promise.all(files.map((bytes) => doc.embedFont(bytes, { subset: true })))
  const supported = fonts.map((f) => new Set(f.getCharacterSet()))
  const width = s.paper === 'letter' ? 612 : s.paper === 'a4' ? 595.28 : s.width
  const height = s.paper === 'letter' ? 792 : s.paper === 'a4' ? 841.89 : s.height
  const m = s.margin,
    body = width - 2 * m,
    top = height - m,
    min = m + 20,
    leading = s.fontSize * 1.4
  if (!(
    width >= 150 &&
    height <= 3000 &&
    width <= 3000 &&
    m >= 12 &&
    top - min >= 100 &&
    body >= 90 &&
    s.columns >= 1 &&
    s.columns <= 4 &&
    s.fontSize >= 7 &&
    s.fontSize <= 30 &&
    s.cellSize >= 0
  ))
    throw RangeError()
  const black = rgb(0, 0, 0)
  function color(hex: string) {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    const gray = 0.3 * r + 0.59 * g + 0.11 * b
    return s.grayscale ? rgb(gray, gray, gray) : rgb(r, g, b)
  }
  function measure(value: string, font: PDFFont, size: number) {
    const glyphs = supported[fonts.indexOf(font)]
    for (const ch of value) if (!glyphs.has(ch.codePointAt(0)!)) throw new Error(t.glyph + ' · ' + ch)
    return font.widthOfTextAtSize(value, size)
  }
  let page: PDFPage,
    y = top,
    column = 0
  function draw(
    value: string,
    x: number,
    baseline: number,
    size: number,
    font = fonts[0],
    ink = black,
    max = body,
  ) {
    if (!value) return
    const len = measure(value, font, size)
    if (len > max + 0.01 || baseline < 0 || x + len > width - m + 0.1 || baseline > height - m)
      throw RangeError()
    page.drawText(value, { x, y: baseline, size, font, color: ink })
  }
  function addPage() {
    if (doc.getPageCount() >= 200) throw RangeError()
    page = doc.addPage([width, height])
    y = top
    column = 0
    if (!nyt) draw(String(doc.getPageCount()), m, m, 9)
    return page
  }
  addPage()
  for (const value of [s.pdfTitle ? p.title : '', !s.anonymous && s.includeAuthor ? p.author : '']) {
    if (!value) continue
    y -= 18
    draw(value, m, y, 14, fonts[1])
    y -= 6
  }
  const { numbers } = scan(p)
  const numbered = (i: number) => p.cells[i].label || String(numbers.get(i) ?? '')
  if (nyt && !s.anonymous) {
    for (const key of authorFields) {
      if (!contact[key]) continue
      for (const line of contact[key]!.split(/\r\n?|\n/)) {
        y -= 14
        draw(line, m, y + 1, 14, fonts[1])
      }
    }
    y -= 24
  }
  if (format === 'blank' || format === 'solution' || nyt) {
    const size = s.cellSize || Math.min(body / p.width, (y - min) / p.height, nyt ? 23 : 40)
    if (nyt) y = Math.min(y, 407 + (size * p.height) / 2)
    if (size < 8 || size * p.width > body + 0.01 || size * p.height > y - min + 0.01) throw RangeError()
    const left = (width - size * p.width) / 2
    p.cells.forEach((c, i) => {
      const x = left + (i % p.width) * size,
        base = y - (Math.floor(i / p.width) + 1) * size
      const paper = c.block ? black : c.shade ? color(c.shade) : rgb(1, 1, 1)
      page.drawRectangle({
        x,
        y: base,
        width: size,
        height: size,
        color: paper,
        borderWidth: 0.55,
        borderColor: black,
      })
      if (c.block) return
      const foreground = darkShade(c.shade) ? rgb(1, 1, 1) : black
      const inset = c.outline ? Math.min(1.2, size * 0.05) : 0
      if (inset) {
        page.drawRectangle({
          x: x + inset,
          y: base + inset,
          width: size - 2 * inset,
          height: size - 2 * inset,
          borderWidth: inset * 1.4,
          borderColor: foreground,
        })
      }
      if (c.circle)
        page.drawCircle({
          x: x + size / 2,
          y: base + size / 2,
          size: size * 0.46,
          borderWidth: 0.6,
          borderColor: foreground,
          opacity: 0,
          borderOpacity: 1,
        })
      const number = s.numbered ? numbered(i) : ''
      if (number) {
        const offset = inset * 1.7
        const fs = size * (nyt ? 0.29 : 0.22)
        if (c.circle)
          page.drawRectangle({
            x: x + offset + 0.4,
            y: base + size * 0.74 - offset,
            width: measure(number, fonts[0], fs) + 1,
            height: fs,
            color: paper,
          })
        draw(
          number,
          x + 1 + offset,
          base + size * 0.76 - offset,
          fs,
          fonts[0],
          c.numberInk ? color(c.numberInk) : foreground,
          size - 2 - offset,
        )
      }
      if (format === 'solution' || nyt) {
        const token = (c.display || c.token).toUpperCase()
        if (!token) return
        const font = fonts[1],
          fs = Math.min(size * (nyt ? 0.65 : 0.5), (size - 2) / measure(token, font, 1))
        if (fs < 5) throw RangeError()
        draw(
          token,
          x + (size - measure(token, font, fs)) / 2,
          base + size * 0.15,
          fs,
          font,
          c.ink ? color(c.ink) : foreground,
          size - 2,
        )
      }
    })
    y -= size * p.height + 16
  }
  if (nyt) {
    if (p.entries.length) submissionClues(p, fonts, numbered, addPage)
    return { bytes: await doc.save(), pages: doc.getPageCount() }
  }
  const cols = format === 'cover' ? 1 : s.columns
  const colWidth = (body - 16 * (cols - 1)) / cols
  if (colWidth < 55) throw RangeError()
  let first = y
  function room(lines = 1) {
    if (y - lines * leading >= min) return
    if (column + 1 < cols && first - lines * leading >= min) {
      column++
      y = first
    } else {
      addPage()
      first = y
    }
    if (y - lines * leading < min) throw RangeError()
  }
  const left = () => m + column * (colWidth + 16)
  function line(label: string, value: string, marks: Project['entries'][number]['marks'] = []) {
    const indent = label ? measure(label, fonts[1], s.fontSize) + 6 : 0
    if (indent >= colWidth - 10) throw RangeError()
    room()
    draw(label, left(), y - s.fontSize, s.fontSize, fonts[1])
    let x = indent,
      pos = 0
    function newline() {
      y -= leading
      room()
      x = indent
    }
    for (const part of value.split(/(\s+)/)) {
      if (!part) continue
      const mark = marks.find((a) => a.start <= pos && a.end > pos)
      const font = fonts[(mark?.bold ? 1 : 0) + (mark?.italic ? 2 : 0)]
      if (part.includes('\n')) {
        newline()
        pos += part.length
        continue
      }
      if (part === '\r') continue
      const word = part.replaceAll('\t', '    ')
      const len = measure(word, font, s.fontSize)
      if (x + len > colWidth && x !== indent) newline()
      if (x === indent && !word.trim()) {
        pos += part.length
        continue
      }
      if (len > colWidth - indent) {
        for (const ch of word) {
          const length = measure(ch, font, s.fontSize)
          if (x + length > colWidth) newline()
          draw(ch, left() + x, y - s.fontSize, s.fontSize, font, black, colWidth - x)
          x += length
        }
      } else {
        draw(word, left() + x, y - s.fontSize, s.fontSize, font, black, colWidth - x)
        x += len
      }
      pos += part.length
    }
    y -= leading
  }
  if (format === 'cover') {
    for (const k of fields) {
      if (s.anonymous && ['email', 'phone', 'address', 'byline'].includes(k)) continue
      if (contact[k]) {
        room(2)
        line(t[k], '')
        line('', contact[k]!)
      }
    }
  } else if (format !== 'solution')
    for (const dir of ['across', 'down'] as const) {
      const entries = p.entries.filter((a) => a.dir === dir)
      if (!entries.length) continue
      room(2)
      line(t[dir], '')
      for (const e of entries) {
        const refs = references(p, e, (a) => numbered(a.at[0]) + ' ' + t[a.dir])
        const answer = e.answer.join('').toUpperCase()
        const value =
          format === 'answers'
            ? answer
            : [e.clue, refs, format === 'manuscript' ? answer : ''].filter(Boolean).join('  ')
        line(s.numbered ? numbered(e.at[0]) : '', value, format === 'answers' ? [] : e.marks)
      }
    }
  return { bytes: await doc.save(), pages: doc.getPageCount() }
}
