import type { PDFFont, PDFPage } from 'pdf-lib'
import type { Entry, Project } from './model.ts'
import { references } from './proof.ts'
import { t } from './text.ts'

type Run = { text: string; font: PDFFont; width: number }

// The sample uses 12 pt type, double spacing between rows, and a hanging indent.
function wrap(text: string, marks: Entry['marks'], fonts: PDFFont[], width: number) {
  const lines: Run[][] = [[]]
  let used = 0
  function newline() {
    if (lines.length > 11000) throw RangeError()
    lines.push([])
    used = 0
  }
  function append(run: Run) {
    lines[lines.length - 1].push(run)
    used += run.width
  }
  let markIndex = 0
  for (const match of text.matchAll(/\r\n|[\r\n]|[^\S\r\n]+|\S+/gu)) {
    const part = match[0]
    if (/^[\r\n]/.test(part)) {
      newline()
      continue
    }
    const runs: Run[] = []
    let pos = match.index
    for (const ch of part) {
      while (marks[markIndex]?.end <= pos) markIndex++
      const mark = marks[markIndex]?.start <= pos ? marks[markIndex] : undefined
      const font = fonts[(mark?.bold ? 1 : 0) + (mark?.italic ? 2 : 0)]
      if (runs.at(-1)?.font !== font) runs.push({ text: '', font, width: 0 })
      runs[runs.length - 1].text += ch === '\t' ? '    ' : ch
      pos += ch.length
    }
    for (const run of runs) run.width = run.font.widthOfTextAtSize(run.text, 12)
    const length = runs.reduce((n, run) => n + run.width, 0)
    if (used && used + length > width) newline()
    if (!used && !part.trim()) continue
    for (const run of runs) {
      if (run.width <= width) {
        if (used + run.width > width) newline()
        append(run)
      } else {
        for (const ch of run.text) {
          const w = run.font.widthOfTextAtSize(ch, 12)
          if (used + w > width) newline()
          append({ text: ch, font: run.font, width: w })
        }
      }
    }
  }
  return lines
}

export function submissionClues(
  p: Project,
  fonts: PDFFont[],
  number: (i: number) => string,
  next: () => PDFPage,
) {
  const top = 721,
    bottom = 71,
    answerX = 390
  let page = next(),
    y = top
  function newPage() {
    page = next()
    y = top
  }
  function write(runs: Run[] | undefined, x: number) {
    for (const run of runs ?? []) {
      page.drawText(run.text, { x, y, font: run.font, size: 12 })
      x += run.width
    }
  }
  for (const dir of ['across', 'down'] as const) {
    let heading = true
    for (const e of p.entries.filter((e) => e.dir === dir)) {
      const label = number(e.at[0])
      const indent = fonts[0].widthOfTextAtSize(label + ' ', 12)
      if (indent > 300) throw RangeError()
      const refs = references(p, e, (a) => number(a.at[0]) + ' ' + t[a.dir])
      const clue = wrap(
        [e.clue, refs].filter(Boolean).join('  '),
        e.marks,
        fonts,
        answerX - 36 - indent - 18,
      )
      const answer = wrap(e.answer.join('').toUpperCase(), [], fonts, 576 - answerX)
      const lines = Math.max(clue.length, answer.length)
      if (heading && y !== top) y -= 24
      if (y - (heading ? 24 : 0) - (lines - 1) * 12 < bottom && y !== top) newPage()
      if (heading) {
        page.drawText(t[dir].toUpperCase(), { x: 36, y, font: fonts[0], size: 12 })
        y -= 24
        heading = false
      }
      page.drawText(label, { x: 36, y, font: fonts[0], size: 12 })
      for (let j = 0; j < lines; j++) {
        if (y < bottom) newPage()
        write(clue[j], 36 + indent)
        write(answer[j], answerX)
        y -= 12
      }
      y -= 12
    }
  }
}
