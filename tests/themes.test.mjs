import { solve } from '../src/fill.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { create, edit } from '../src/model.ts'
import { arrange, placeTheme, statistics } from '../src/themes.ts'
import { buildIndex, defaults, matches } from '../src/words.ts'
test('ordered mirrored themes on Sunday grid and crossing locks', () => {
  const p = edit(create(21, 21), (d) => {
    for (const y of [0, 2, 18, 20]) d.cells[y * 21 + 10].block = true
  })
  const tray = ['FIRSTLIGHT', 'NIGHTTRAIN'].map((letters) => ({
    letters,
    partner: 'SECONDWIND',
    dir: 'across',
  }))
  const choice = arrange(p, tray).results[0]
  assert.equal(choice.entries.length, 4)
  const q = edit(p, (d) => placeTheme(d, choice))
  assert.equal(q.entries.filter((a) => a.locked).length, 4)
  assert.throws(() =>
    edit(q, (d) => {
      d.cells[0].token = 'Z'
    }),
  )
  assert.equal(statistics(q).blocks, 4)
})
test('four squares can hold HEART and share EA', () => {
  const p = create(4, 4)
  const a = arrange(p, [{ letters: 'H[EA]RT', dir: 'across' }]).results[0]
  const q = edit(p, (d) => placeTheme(d, a))
  assert.equal(q.entries.find((e) => e.dir === 'down' && e.at[0] === 1).answer[0], 'EA')
})
test('length and tag rules do not weaken score minimums', () => {
  const index = buildIndex(
    { lists: [], personal: [{ word: 'CAT', score: 80, tags: 'pet' }], banned: [] },
    'test',
  )
  assert.equal(matches(index, '*', { ...defaults, requiredTag: 'pet', byLength: '3=81' }).length, 0)
  assert.equal(matches(index, '*', { ...defaults, omitTag: 'pet' }).length, 0)
})
test('compare three regional alternatives, then fill the opposite corner without touching themes', () => {
  const nw = [0, 1, 2, 21, 22, 23, 42, 43, 44],
    se = nw.map((i) => 440 - i)
  const p = edit(create(21, 21), (d) => {
    d.cells.forEach((c, i) => {
      c.block = true
    })
    for (const i of nw.concat(se)) d.cells[i].block = false
    for (const y of [5, 7, 13, 15]) for (let x = 6; x < 15; x++) d.cells[21 * y + x].block = false
  })
  const placement = arrange(p, [
    { dir: 'across', letters: 'FIRSTWORD', partner: 'FINALWORD' },
    { dir: 'across', letters: 'TWILIGHTS', partner: 'MOONLIGHT' },
  ]).results[0]
  const locked = edit(p, (d) => placeTheme(d, placement))
  const index = buildIndex(
    {
      lists: [],
      personal: ['AAA', 'AAB', 'ABB', 'BBB', 'BAA'].map((word, i) => ({
        word,
        score: 95 - i,
        tags: '',
      })),
      banned: [],
    },
    'sample',
  )
  const plan = {
    scope: nw,
    repeats: true,
    slot: 0,
    seed: 19,
    budget: 1000,
    solutions: 3,
    fragment: 0,
    filter: defaults,
    replace: false,
  }
  function apply(p, scope) {
    const result = solve(index, p, { ...plan, scope })
    assert.equal(new Set(result.items.map((r) => r.tokens.join(''))).size, 3)
    for (const item of result.items)
      assert(p.cells.every((c, i) => scope.includes(i) || item.tokens[i] === c.token))
    return edit(p, (d) => result.items[0].tokens.forEach((v, i) => (d.cells[i].token = v)))
  }
  const first = apply(locked, nw)
  const second = apply(first, se)
  assert.deepEqual(
    second.entries.filter((a) => a.locked),
    locked.entries.filter((a) => a.locked),
  )
  assert(nw.concat(se).every((i) => !!second.cells[i].token))
})
