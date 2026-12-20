import test from 'node:test'
import assert from 'node:assert/strict'
import { create } from '../src/model.ts'
import { checkAnswers } from '../src/solve.ts'

test('checking a partial grid ignores blanks and reports only incorrect positions', () => {
  const p = create(2, 2)
  p.cells[0].token = 'EA'
  p.cells[1].token = 'T'
  p.cells[2].block = true
  p.cells[3].token = 'O'
  assert.deepEqual(checkAnswers(p, ['ea', '', '', '']), { correct: false, incorrect: [] })
  assert.deepEqual(checkAnswers(p, ['E', '', '', 'A']), { correct: false, incorrect: [0, 3] })
  assert.deepEqual(checkAnswers(p, ['ea', 'T', '', 'O']), { correct: true, incorrect: [] })
  assert.throws(() => checkAnswers(p, ['EA']), TypeError)
})
