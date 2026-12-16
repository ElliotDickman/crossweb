import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fit } from '../src/fill.ts'
import { buildIndex, defaults, matches, parseList } from '../src/words.ts'
import { create, edit } from '../src/model.ts'
const make = (words) =>
  buildIndex(
    {
      personal: [],
      lists: [{ name: 'sample', enabled: true, rows: parseList(words.split(' ').join('\n')).rows }],
      banned: [],
    },
    'mine',
  )
const p = create(3, 3)
const plan = {
  filter: defaults,
  repeats: true,
  scope: p.cells.map((_, i) => i),
  replace: false,
  seed: 0,
  budget: 1000,
  slot: 0,
  solutions: 100,
  fragment: 0,
}
test('scored list patterns, sets, exclusions, anagrams and priority', () => {
  const rows = parseList('CAT;90\nCAR;80\nCAN;70\nCAP;60\nBAD;200')
  assert.deepEqual(rows.bad, [5])
  const lib = { lists: [{ name: 'one', enabled: true, rows: rows.rows }], banned: [], personal: [] }
  const index = buildIndex(lib, 'mine')
  assert.deepEqual(
    matches(index, 'C?T').map((r) => r.key),
    ['CAT'],
  )
  assert.equal(matches(index, 'CA*').length, 4)
  assert.equal(matches(index, 'CA[!TP]').length, 2)
  assert.equal(matches(index, '*', { ...defaults, anagram: 'ACT' })[0].word, 'CAT')
  lib.banned.push('CAR')
  lib.personal.push({ word: 'CAN', score: 99, tags: '' })
  assert.deepEqual(
    matches(buildIndex(lib, 'mine'), 'CA*').map((r) => r.key),
    ['CAN', 'CAT', 'CAP'],
  )
})
test('fixed rebus uses one crossing square', () => {
  const grid = edit(create(4, 4), (d) => {
    d.cells[1].token = 'EA'
  })
  const items = fit(make('HEART'), grid, plan, false)
  assert.deepEqual(items[0].tokens.slice(0, 4), ['H', 'EA', 'R', 'T'])
})
