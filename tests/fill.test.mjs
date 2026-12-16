import { test } from 'node:test'
import assert from 'node:assert/strict'
import { decisions, solve, fit } from '../src/fill.ts'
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
test('known word square, repeats, locked blank and budget', () => {
  const index = make('CAT ARE TEN')
  assert.deepEqual(
    solve(index, p, plan).items.map((r) => r.tokens.join('')),
    ['CATARETEN'],
  )
  assert.equal(solve(index, p, { ...plan, repeats: false }).status, 'impossible')
  assert.equal(solve(index, p, { ...plan, budget: 0 }).status, 'timeout')
  assert.equal(
    solve(
      index,
      edit(p, (d) => {
        d.cells[0].locked = true
      }),
      plan,
    ).status,
    'conflict',
  )
})
test('compare small grid solutions against exhaustive enumeration', () => {
  const words = ['AAA', 'AAB', 'ABB', 'BBB', 'BAA'],
    index = make(words.join(' '))
  const expected = []
  for (const a of words)
    for (const b of words)
      for (const c of words)
        if ([0, 1, 2].every((i) => words.includes(a[i] + b[i] + c[i]))) expected.push(a + b + c)
  assert.deepEqual(
    solve(index, p, plan)
      .items.map((r) => r.tokens.join(''))
      .sort(),
    expected.sort(),
  )
})
test('fixed rebus uses one crossing square', () => {
  const grid = edit(create(4, 4), (d) => {
    d.cells[1].token = 'EA'
  })
  const items = fit(make('HEART'), grid, plan, false)
  assert.deepEqual(items[0].tokens.slice(0, 4), ['H', 'EA', 'R', 'T'])
})
test('scoped refill preserves letters outside the region and locks', () => {
  const grid = edit(p, (d) => {
    d.cells[0].token = 'C'
    d.cells[0].locked = true
    d.cells[1].token = 'Z'
  })
  const result = solve(make('CAT ARE TEN'), grid, { ...plan, replace: true, scope: [0, 1, 2] })
  assert.deepEqual(result.items[0].tokens, ['C', 'A', 'T', '', '', '', '', '', ''])
})
test('crossing support is weaker than a proof', () => {
  const index = make('CAT CAR ARE TEN')
  const options = fit(index, p, plan, true)
  for (const row of options) assert(row.support.every((x) => x > 0))
  assert(options.length > 0)
  const impossible = edit(p, (d) => {
    d.cells[0].token = 'Z'
  })
  assert.equal(solve(index, impossible, plan).status, 'impossible')
})
test('direct crossings alone cannot certify a distinct completion', () => {
  const index = make('AAA AAB ABB BBB BAA')
  const distinct = { ...plan, repeats: false }
  assert.equal(fit(index, p, distinct, true).length, 5)
  assert.equal(solve(index, p, distinct).status, 'impossible')
})
test('resuming a decision stack preserves alternatives, scores and deterministic ordering', () => {
  const index = make('AAA AAB ABB BBB BAA')
  const opts = { ...plan, seed: 42 }
  const expected = solve(index, p, opts)
  const run = decisions(index, p, opts)
  const first = run.next()
  assert.equal(first.done, false)
  for (let n = 0; n < 5; n++) assert.equal(run.next().done, false)
  let step = run.next()
  while (!step.done) step = run.next()
  assert.deepEqual(step.value, expected)
})
