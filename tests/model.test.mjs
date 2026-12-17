import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  nextGap,
  nextIncomplete,
  create,
  edit,
  scan,
  blocks,
  Conflict,
  paste,
  reshape,
  region,
  partners,
} from '../src/model.ts'
import { grids } from '../fixtures/grids.mjs'
const expected = JSON.parse(readFileSync('fixtures/expected.json')).tiny
function fixture(g) {
  return edit(create(g[0].length, g.length), (p) =>
    g.forEach((row, y) =>
      [...row].forEach((v, x) => {
        const c = p.cells[y * p.width + x]
        c.token = /[.#]/.test(v) ? '' : v
        c.block = v === '#'
      }),
    ),
  )
}
test('shared start, offsets, singleton and disconnected cells', () => {
  const p = fixture(grids.tiny),
    s = scan(p)
  assert.deepEqual(
    p.entries.map((e) => s.numbers.get(e.at[0]) + e.dir[0].toUpperCase()),
    expected.order,
  )
  assert.deepEqual(
    p.entries.map((e) => e.answer.join('')),
    expected.answers,
  )
  assert.deepEqual(s.crossing[5].down, { slot: 3, offset: 1 })
  const d = scan(fixture(['.#.']))
  assert.equal(d.areas.length, 2)
  assert.equal(d.short.size, 2)
})
test('crossing lock sources, mirrored transaction, boundaries and paste', () => {
  const p = edit(fixture(grids.locked), (p) => {
    p.entries[2].locked = p.entries[6].locked = true
  })
  const snapshot = structuredClone(p)
  for (const change of [
    (d) => blocks(d, [23], true),
    (d) => paste(d, 0, 'across', 'XX'),
    (d) => reshape(d, 6, 5),
    (d) => region(d, [1], 'move', 0),
  ])
    assert.throws(() => edit(p, change), Conflict)
  assert.deepEqual(p, snapshot)
  const q = edit(p, (d) => {
    d.entries[6].locked = false
  })
  assert.throws(
    () =>
      edit(q, (d) => {
        d.cells[6].token = 'X'
      }),
    Conflict,
  )
  const r = edit(q, (d) => {
    d.pattern = true
    d.cells[0].locked = true
  })
  assert.throws(() => edit(r, (d) => paste(d, 0, 'across', 'A')), Conflict)
  assert.throws(() => edit(r, (d) => blocks(d, [2], true)), Conflict)
  assert.equal(edit(r, (d) => paste(d, 2, 'across', 'A')).cells[2].token, 'A')
})
test('mapped resize, renumber, review and displaced records', () => {
  const p = edit(fixture(grids.split), (d) => {
    d.symmetry = 'none'
    d.entries[9].clue = 'For instance'
    d.entries[9].refs = [1]
  })
  const id = p.entries[9].id
  const q = edit(p, (d) => blocks(d, [0], true))
  assert.equal(q.entries.find((e) => e.id === id).clue, 'For instance')
  const r = edit(q, (d) => reshape(d, 7, 6, 0, 1))
  assert.equal(r.entries.find((e) => e.id === id).at[0], 21)
  assert(edit(r, (d) => paste(d, 21, 'across', 'Z')).entries.find((e) => e.id === id).review)
  const s = edit(r, (d) => blocks(d, [24], true))
  assert.deepEqual(
    s.lost.find((e) => e.id === id),
    r.entries.find((e) => e.id === id),
  )
})
test('symmetry and rotation', () => {
  const p = fixture(grids.tiny)
  for (const [symmetry, result] of Object.entries({
    half: [1, 7],
    horizontal: [1, 7],
    vertical: [1, 1],
    none: [1],
    diagonal: [1, 3],
    quarter: [1, 7, 5, 3],
  }))
    assert.deepEqual(partners({ ...p, symmetry }, 1), result)
  const q = edit(p, (d) =>
    region(
      d,
      d.cells.map((_, i) => i),
      'rotate',
      0,
    ),
  )
  assert.equal(q.entries[0].answer.join(''), 'TAC')
  assert.equal(q.entries.find((e) => e.id === 1).dir, 'down')
})

test('skip complete entries, wrap at the last entry and respect row edges for isolated blanks', () => {
  const p = fixture(['AB.', 'CDE', 'FGH'])
  assert.equal(nextGap(p, 8), 2)
  assert.deepEqual(nextIncomplete(p, 0), { index: 2, dir: 'down' })
  assert.deepEqual(nextIncomplete(p, p.entries.length - 1), { index: 2, dir: 'across' })
  assert.equal(nextGap(fixture(['...', '...', '...']), 0), undefined)
  assert.equal(nextIncomplete(fixture(['ABC', 'DEF', 'GHI'])), undefined)
  assert.equal(nextGap(fixture(['AB.', '.DE', 'FGH']), 8), 2)
})
