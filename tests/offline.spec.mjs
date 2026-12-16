import { test, expect } from '@playwright/test'
test('production shell opens with local puzzle and search without a network', async ({
  page: p,
  context,
}) => {
  await p.goto('http://127.0.0.1:5188/')
  await expect(p.locator('[role=gridcell]')).toHaveCount(225)
  await p.evaluate(async () => {
    if (!('serviceWorker' in navigator)) throw Error('Service workers unavailable')
    await navigator.serviceWorker.ready
  })
  await p.waitForFunction(() => navigator.serviceWorker.controller !== null)
  await p.keyboard.type('CAT')
  await expect(p.getByRole('status')).toHaveText('Saved on this device')
  await context.setOffline(true)
  try {
    await p.reload()
    await p.locator('link[rel="icon"]').evaluate(async (link) => {
      const icon = new Image()
      icon.src = link.href
      await icon.decode()
    })
    await expect(p.locator('[role=gridcell]').first()).toContainText('C')
    await p.locator('nav').getByText('Words').click()
    await p.getByText('Search words').click()
    await p.getByLabel('Pattern', { exact: true }).fill('C?T')
    await expect(p.locator('.candidate')).toHaveCount(1)
    await p.locator('nav').getByText('Export').click()
    await p.locator('.menu').getByText('PDF').click()
    await p.getByText('Preview PDF').click()
    await expect(p.locator('iframe')).toHaveAttribute('src', /^blob:/)
  } finally {
    await context.setOffline(false)
  }
})
