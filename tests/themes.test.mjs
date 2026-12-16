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
