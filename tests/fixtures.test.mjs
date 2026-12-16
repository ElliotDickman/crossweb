import test from 'node:test'
import assert from 'node:assert/strict'
import { grids } from '../fixtures/grids.mjs'
test('rectangular sample grids', () => {
  for (const g of Object.values(grids)) assert(g.every((r) => r.length === g[0].length))
  assert.equal(grids.sunday.length, 21)
})
