import { test } from 'node:test'
import assert from 'node:assert/strict'
import { create, edit, paste } from '../src/model.ts'
import { readPuz, writePuz } from '../src/puz.ts'
import { losses } from '../src/exchange.ts'
export const sample = edit(create(3, 3, 'Café'), (d) => {
  paste(d, 0, 'across', 'CAT\nARE\nTEN')
  d.cells[0].token = 'CH'
  d.cells[2].token = 'TT'
  d.cells[3].circle = true
  d.entries.forEach((e, i) => (e.clue = 'Clue ' + i))
  d.notes = 'Notes'
})
test('PUZ preserves clue order, circles and multiple rebuses, checks all sections', () => {
  const bytes = writePuz(sample),
    r = readPuz(bytes)
  assert.equal(r.player, '---------')
  assert.equal(r.project.title, 'Café')
  assert.deepEqual(
    r.project.entries,
    sample.entries.map((e) => ({ ...e, review: false })),
  )
  assert(r.project.cells[3].circle)
  for (const i of [0, 2, 15, 17, 48, 50, 52, 68, bytes.length - 2]) {
    const bad = bytes.slice()
    bad[i] ^= 1
    assert.throws(() => readPuz(bad))
  }
  assert.throws(() => readPuz(bytes.slice(0, -1)))
  assert(losses(create(3, 3), true).blocked.length)
  assert(losses({ ...sample, title: '💡' }, true).blocked.length)
})

test('PUZ exports uppercase rebuses and preserves original fill and clues', () => {
  const p = edit(sample, (d) => {
    d.cells[0].token = 'ch'
    d.cells[0].display = 'c'
    d.cells[1].token = 'a'
  })
  const exported = readPuz(writePuz(p)).project
  assert.equal(exported.cells[0].token, 'CH')
  assert.equal(exported.cells[0].display, 'C')
  assert.equal(exported.cells[1].token, 'A')
  assert.equal(exported.entries[0].clue, p.entries[0].clue)
  assert.equal(p.cells[0].token, 'ch')
})
