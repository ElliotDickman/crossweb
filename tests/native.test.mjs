import { test } from 'node:test'
import assert from 'node:assert/strict'
import { decode, limit } from '../src/native.ts'
import { create, edit, blocks, reshape, region, paste, scan, copyText } from '../src/model.ts'
test('portable data stays verbatim, including prior clues, private notes and rebus display', () => {
  const p = edit(create(4, 4, '  Café  '), (d) => {
    d.entries[0].clue = 'A <b> & “two”'
    d.entries[0].marks = [{ start: 0, end: 1, bold: true, italic: false }]
    d.entries[0].refs = [2]
    d.cells[1].token = 'Ea'
    d.cells[1].display = 'E'
    d.cells[0].circle = true
    d.cells[0].shade = '#ff3232'
    d.notes = 'x\n\n'
  })
  const q = edit(p, (d) => blocks(d, [2], true))
  assert.equal(q.lost[0].answer[1], 'Ea')
  assert.deepEqual(decode(JSON.stringify(q)), q)
})
test('reject foreign, stale, oversized or malformed data', () => {
  for (const mutate of [
    (d) => d.version++,
    (d) => (d.height = 100),
    (d) => (d.entries[0].id = 2),
    (d) => (d.cells[0].shade = 'url(x)'),
    (d) => d.entries[0].at.reverse(),
    (d) => (d.cells[0].token = 'Z'),
    (d) => (d.entries[0].refs = [500]),
    (d) => (d.extra = 1),
  ]) {
    const p = create(5, 5)
    mutate(p)
    assert.throws(() => decode(JSON.stringify(p)))
  }
  assert.throws(() => decode('['.repeat(limit + 1)))
})
test('locked entry cannot expand at a boundary, blank cannot receive a token', () => {
  const p = edit(create(5, 5), (d) => {
    d.symmetry = 'none'
    blocks(d, [3], true)
    d.cells[5].locked = true
  })
  const q = edit(p, (d) => {
    d.entries[0].locked = true
  })
  assert.throws(() => edit(q, (d) => blocks(d, [3], false)))
  assert.throws(() => edit(q, (d) => paste(d, 5, 'down', 'CAT')))
  assert.throws(() => edit(q, (d) => reshape(d, 5, 6, 0, 1)))
  assert.equal(
    edit(q, (d) => {
      d.cells[0].circle = true
    }).cells[0].circle,
    true,
  )
})
test('region movement, plain copy, row insert and removal', () => {
  const p = edit(create(5, 4), (d) => paste(d, 0, 'across', 'AB\nCD'))
  const q = edit(p, (d) => region(d, [0, 1, 5, 6], 'move', 7))
  assert.equal(copyText(q, [7, 8, 12, 13]), 'AB\nCD')
  const r = edit(q, (d) => reshape(d, 5, 5, 0, 1, 1))
  const s = edit(r, (d) => reshape(d, 5, 4, 0, -1, 1))
  assert.deepEqual(q.cells, s.cells)
})
test('seed 19 repeated edits preserve valid spans and snapshots', () => {
  let p = create(9, 9),
    seed = 19
  const snapshots = []
  for (let n = 0; n < 100; n++) {
    seed = (seed * 16807) % 2147483647
    snapshots.push([p, JSON.stringify(p)])
    const i = seed % 81
    p = edit(p, (d) => blocks(d, [i], !d.cells[i].block))
    assert.equal(scan(p).spans.length, p.entries.length)
    decode(JSON.stringify(p))
  }
  for (const [prev, raw] of snapshots.reverse()) assert.equal(JSON.stringify(prev), raw)
})
