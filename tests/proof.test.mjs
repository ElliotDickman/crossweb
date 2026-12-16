import test from 'node:test'
import assert from 'node:assert/strict'
import { create, edit, blocks, scan } from '../src/model.ts'
import { clueChanges, proof, references, replaceClues } from '../src/proof.ts'
import { decode } from '../src/native.ts'
test('links follow identity and marks survive renumber and split', () => {
  const p = edit(create(7, 7), (d) => {
    d.symmetry = 'none'
    const e = d.entries[9]
    e.clue = 'An example'
    e.refs = [d.entries[10].id]
    e.marks = [{ start: 0, end: 2, bold: true, italic: false }]
    e.editorial = { draft: 'Other', note: 'private', exception: '', privateMark: true }
  })
  const q = edit(p, (d) => blocks(d, [0], true))
  const e = q.entries.find((a) => a.id === p.entries[9].id)
  assert.deepEqual(e, p.entries[9])
  const label = (x, a) => String(scan(x).numbers.get(a.at[0]))
  assert.notEqual(
    references(q, e, (a) => label(q, a)),
    references(p, e, (a) => label(p, a)),
  )
  const r = edit(q, (d) => blocks(d, [17], true))
  assert.deepEqual(
    decode(JSON.stringify(r)).lost.find((a) => a.id === e.id),
    e,
  )
})
test('bulk paste keeps unmatched rows and previous clues', () => {
  const p = create(3, 3)
  p.entries[0].clue = 'First'
  const { updates, unmatched } = clueChanges(p, '', '', '1A\tNew\n1D\tShared\n9A\tUnknown')
  assert.deepEqual(unmatched, [3])
  const q = edit(p, (d) => replaceClues(d, updates))
  assert.equal(q.entries[1].clue, 'Shared')
  assert.equal(q.lost[0].clue, 'First')
  assert.equal(p.entries[0].clue, 'First')
  assert(proof(q).length > 0)
})
