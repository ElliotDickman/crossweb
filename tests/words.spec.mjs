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
  await p.emulateMedia({ media: 'print' })
  await expect(p.locator('.onScreen').first()).toBeHidden()
  await p.emulateMedia({ media: 'screen' })
  // Switching to print media hides the pane and can move browser focus.
  await cat.press('Escape')
  await expect(p.locator('.preview')).toHaveCount(0)
  await expect(p.locator('main > header').getByRole('button', { name: 'Undo' })).toBeDisabled()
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
  await p.locator('.tools input[type=file]').setInputFiles({
    name: 'extra.tsv',
    mimeType: 'text/plain',
    buffer: Buffer.from('CAT\t99\nXXX\t150'),
  })
  await expect(p.getByText('Rows · 1', { exact: true })).toBeVisible()
  await p.locator('.tools').getByText('Add', { exact: true }).click()
  await p.locator('.tools').getByRole('checkbox').first().uncheck()
  await p.locator('.tools').getByText('Undo').click()
  await words(p, 'Search words')
  await p.getByLabel('Pattern', { exact: true }).fill('CAT')
  await expect(p.locator('.candidate')).toContainText('99 · extra.tsv')
})
test('automatic fill and undo with repeated answers', async ({ page: p }) => {
  await tiny(p)
  await words(p, 'Fill grid')
  await p.getByLabel('Allow repeats').check()
  await p.getByText('Start', { exact: true }).click()
  await expect(p.locator('.candidate').first()).toBeVisible()
  await p.locator('.candidate').first().focus()
  await expect(p.locator('.preview')).toHaveCount(9)
  await p.keyboard.press('Enter')
  await expect(p.locator('[role=gridcell] span')).toHaveText([
    'C',
    'A',
    'T',
    'A',
    'R',
    'E',
    'T',
    'E',
    'N',
  ])
  await p.keyboard.press('Meta+z')
  await expect(p.locator('[role=gridcell] span')).toHaveText(Array(9).fill(''))
})
test('stop and late messages cannot write a revision', async ({ page: p }) => {
  await p.addInitScript(() => {
    const Native = window.Worker
    window.Worker = class extends Native {
      postMessage(msg) {
        const callback = this.onmessage
        setTimeout(
          () =>
            callback({
              data: {
                ...msg,
                status: 'complete',
                nodes: 1,
                items: [{ tokens: Array(9).fill('Z'), score: 1, weakest: 1 }],
              },
            }),
          300,
        )
      }
    }
  })
  await tiny(p)
  await words(p, 'Fill grid')
  await p.getByText('Start', { exact: true }).click()
  await p.getByText('Stop', { exact: true }).click()
  await p.waitForTimeout(400)
  await expect(p.locator('.candidate')).toHaveCount(0)
  await expect(p.locator('main > header').getByRole('button', { name: 'Undo' })).toBeDisabled()
})
test('theme position, entry lock and inventory navigation', async ({ page: p }) => {
  await tiny(p)
  await words(p, 'Theme entries')
  await p.getByLabel('Phrase').fill('Cat')
  await p.getByLabel('Opposite entry').fill('TEN')
  await p.locator('.tools').getByText('Add').click()
  const option = p.locator('.tools button').filter({ hasText: 'Lock entry' }).first()
  await option.focus()
  await expect(p.locator('.preview')).toHaveCount(6)
  await option.click()
  await expect(p.locator('.locked')).toHaveCount(6)
  await words(p, 'Entry list')
  await p.locator('.tools button').filter({ hasText: 'TEN' }).first().click()
  await expect(p.locator('[role=gridcell]').nth(6)).toBeFocused()
})
test('real worker pauses, resumes and invalidates on settings change', async ({ page: p }) => {
  // Send the pause immediately behind the job to exercise even a tiny board.
  await p.addInitScript(() => {
    const Native = window.Worker
    window.Worker = class extends Native {
      postMessage(msg) {
        super.postMessage(msg)
        if (msg.mode === 'fill')
          super.postMessage({ id: msg.id, revision: msg.revision, action: 'pause' })
      }
    }
  })
  await tiny(p)
  await words(p, 'Fill grid')
  await p.getByLabel('Allow repeats').check()
  await p.getByText('Start', { exact: true }).click()
  const resume = p.getByText('Resume', { exact: true })
  await resume.click()
  await expect(p.locator('.candidate').first()).toBeVisible()
  await p.getByText('Start', { exact: true }).click()
  await expect(resume).toBeVisible()
  await p.getByLabel('Allow repeats').uncheck()
  await expect(resume).toHaveCount(0)
  await expect(p.locator('.candidate')).toHaveCount(0)
})
