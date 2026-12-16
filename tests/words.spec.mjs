import { test, expect } from '@playwright/test'
import { create } from '../src/model.ts'
async function words(p, name) {
  await p.locator('nav').getByRole('button', { name: 'Words' }).click()
  await p.locator('.menu').getByText(name, { exact: true }).click()
}
async function tiny(p) {
  await p.goto('/')
  await expect(p.locator('[role=gridcell]')).toHaveCount(225)
  await p
    .locator('input[type=file]')
    .first()
    .setInputFiles({
      name: 'tiny.crossweb',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(create(3, 3))),
    })
  await expect(p.getByRole('status')).toHaveText('Saved on this device')
}
test('search scores, exclusions, preview and discard', async ({ page: p }) => {
  await tiny(p)
  await words(p, 'Search words')
  const query = p.getByLabel('Pattern', { exact: true }),
    rows = p.locator('.candidate')
  await query.fill('C?T')
  await expect(rows).toHaveCount(1)
  await query.fill('CA*')
  await expect(rows).toHaveCount(4)
  await p.locator('.tools section').filter({ hasText: 'CAR' }).getByText('Exclude').click()
  await expect(rows).toHaveCount(3)
  await p.locator('.tools section').filter({ hasText: 'CAN' }).getByText('+1').click()
  await expect(p.locator('.tools')).toContainText('CAN · 71 · Personal')
  await p.reload()
  await expect(p.getByRole('status')).toHaveText('Saved on this device')
  await words(p, 'Find fits')
  await expect(rows).toHaveCount(5)
  const cat = rows.filter({ hasText: 'CAT' })
  await cat.focus()
  await expect(p.locator('.preview')).toHaveCount(3)
  await p.keyboard.press('Escape')
  await expect(p.locator('.preview')).toHaveCount(0)
  await expect(p.locator('header').getByText('Undo').first()).toBeDisabled()
  await words(p, 'Find fits')
  await cat.press('Enter')
  await expect(p.locator('[role=gridcell]').first()).toContainText('C')
  await p.keyboard.press('Meta+z')
  await expect(p.locator('[role=gridcell]').first()).not.toContainText('C')
})
test('list import, priority, enable and undo', async ({ page: p }) => {
  await tiny(p)
  await words(p, 'Word lists')
  await p.getByText('Import list').click()
  await p
    .locator('.tools input[type=file]')
    .setInputFiles({
      name: 'extra.tsv',
      mimeType: 'text/plain',
      buffer: Buffer.from('CAT\t99\nXXX\t150'),
    })
  await expect(p.getByText('Rows · 1', {exact:true})).toBeVisible()
  await p.locator('.tools').getByText('Add', { exact: true }).click()
  await p.locator('.tools').getByRole('checkbox').first().uncheck()
  await p.locator('.tools').getByText('Undo').click()
  await words(p, 'Search words')
  await p.getByLabel('Pattern', { exact: true }).fill('CAT')
  await expect(p.locator('.candidate')).toContainText('99 · extra.tsv')
})
