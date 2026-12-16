import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { create, edit } from '../src/model.ts'
import { render } from '../src/pdf.ts'
import { initial, formats } from '../src/printSettings.ts'
const fonts = ['400-normal', '700-normal', '400-italic', '700-italic'].map((s) =>
  readFileSync(
    new URL(import.meta.resolve('@fontsource/noto-sans/files/noto-sans-latin-' + s + '.woff')),
  ),
)
const p = edit(create(21, 21, 'Été'), (d) => {
  d.author = 'SealedByline'
  d.notes = 'SealedNotes'
  d.cells[0].token = 'Q'
  d.cells[1].circle = true
  d.cells[1].token = 'EA'
  d.entries[0].clue = 'Café’s ' + 'long wrapping text '.repeat(30)
  d.entries[0].marks = [{ start: 0, end: 6, bold: true, italic: true }]
  d.entries[0].editorial = {
    note: 'PrivateReview',
    privateMark: true,
    draft: 'FirstDraft',
    exception: '',
  }
})
test('Letter, A4, solution, manuscript and cover render with subset fonts', async () => {
  for (const format of [...formats, 'a4']) {
    const result = await render(
      p,
      {
        format: format === 'a4' ? 'blank' : format,
        contact: { email: 'PrivateEmail', category: 'Sunday' },
        settings: { ...initial, includeAuthor: true, paper: format === 'a4' ? 'a4' : 'letter' },
      },
      fonts,
    )
    assert(result.pages > 0)
    assert.equal(Buffer.from(result.bytes.slice(0, 4)).toString(), '%PDF')
    if (process.env.CROSSWEB_PROOF) {
      mkdirSync('private/pdf', { recursive: true })
      writeFileSync('private/pdf/' + format + '.pdf', result.bytes)
    }
  }
})
test('unsupported glyph and overflow fail before publication', async () => {
  await assert.rejects(
    render({ ...p, title: '🐝' }, { format: 'blank', settings: initial, contact: {} }, fonts),
    /Missing character/,
  )
  await assert.rejects(
    render(p, { format: 'solution', settings: { ...initial, cellSize: 100 }, contact: {} }, fonts),
    RangeError,
  )
})
