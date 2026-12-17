import { test, expect } from '@playwright/test'

const button = (page, name) => page.getByRole('button', { name, exact: true })
async function file(page, item) {
  await button(page, 'File').click()
  await button(page, item).click()
}
const user = { id: 'fixture', email: 'fixture@example.com', name: 'Test' }
const session = { user, session: { userId: user.id, expiresAt: '2099-01-01T00:00:00Z' } }

test('the puzzle API refuses unauthenticated reads and writes', async ({ request }) => {
  for (const method of ['GET', 'POST', 'PUT', 'DELETE']) {
    const response = await request.fetch('/api/puzzles', { method })
    expect(response.status()).toBe(401)
    expect(response.headers()['cache-control']).toContain('no-store')
  }
})

test('Google sends the editor origin and resolves the session on return', async ({ page }) => {
  let sent = false
  await page.route('**/test-auth/**', (route) => {
    const req = route.request()
    if (req.url().includes('sign-in/social')) {
      const { provider, callbackURL } = req.postDataJSON()
      sent = provider === 'google' && callbackURL === new URL(page.url()).origin
      return route.fulfill({
        json: { url: callbackURL + '/?neon_auth_session_verifier=fixture', redirect: true },
      })
    }
    return route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify(sent ? session : null),
    })
  })
  await page.goto('/')
  await file(page, 'Account')
  await button(page, 'Sign in with Google').click()
  await expect(button(page, 'Sign out')).toBeVisible()
  await expect(page.getByRole('dialog')).toContainText(user.email)
  expect(sent).toBe(true)
  await expect(page).toHaveURL('http://127.0.0.1:5187/')
})

test('opt in, offline edits, resume, conflict, copy, reopen and remove', async ({ page, context }) => {
  await page.route('**/test-auth/**', (route) =>
    route.fulfill({ json: route.request().url().endsWith('/token') ? { token: 'fixture' } : session }),
  )
  const records = []
  await page.route('**/api/puzzles**', (route) => {
    const req = route.request()
    const q = new URL(req.url()).searchParams
    const id = q.get('id')
    const row = records.find((r) => r.id === id)
    if (req.headers()['x-crossweb-user'] !== user.id || req.headers().authorization !== 'Bearer fixture')
      return route.fulfill({ status: 401 })
    if (req.method() === 'GET') return route.fulfill({ json: row || records })
    if (req.method() === 'POST') {
      const puzzle = req.postDataJSON()
      const next = {
        id: String(records.length + 1),
        title: puzzle.title,
        revision: 1,
        modified: '2026-12-16',
        puzzle,
      }
      records.push(next)
      return route.fulfill({ json: next })
    }
    if (row.revision !== Number(q.get('revision'))) return route.fulfill({ status: 409 })
    if (req.method() === 'DELETE') records.splice(records.indexOf(row), 1)
    else {
      row.puzzle = req.postDataJSON()
      row.revision++
    }
    return route.fulfill({ json: row })
  })
  await page.goto('/')
  const cell = (i) => page.getByRole('gridcell').nth(i)
  await cell(0).press('A')
  await expect(page.getByRole('status')).toHaveText('Saved on this device')
  await button(page, 'Open online puzzles').click()
  await expect(page.getByText('No online puzzles.')).toBeVisible()
  expect(records).toHaveLength(0)
  await button(page, 'Save online').click()
  await expect(page.locator('.cloud-row')).toHaveCount(1)
  await button(page, 'Close').click()
  await context.setOffline(true)
  await cell(1).press('B')
  await expect(page.getByRole('status')).toHaveText('Online save pending')
  expect(records[0].puzzle.cells[1].token).toBe('')
  await context.setOffline(false)
  await expect(page.getByRole('status')).toHaveText('Saved online')
  expect(records[0].puzzle.cells[1].token).toBe('B')
  records[0].revision++
  await cell(2).press('C')
  await page.waitForResponse((r) => r.status() === 409)
  await file(page, 'Online puzzles')
  await expect(page.getByRole('alert')).toContainText('changed')
  expect(records[0].puzzle.cells[2].token).toBe('')
  await button(page, 'Save a new online copy').click()
  await expect(page.locator('.cloud-row')).toHaveCount(2)
  expect(records[1].puzzle.cells[2].token).toBe('C')
  // Hold the local link lookup until the online list has already loaded.
  await page.evaluate(() => {
    const read = IDBObjectStore.prototype.get
    IDBObjectStore.prototype.get = function (key) {
      if (this.name === 'resources' && String(key).startsWith('online:')) {
        IDBObjectStore.prototype.get = read
        this.transaction.addEventListener('complete', (event) => {
          event.stopImmediatePropagation()
          window.releaseLink = () => this.transaction.oncomplete(event)
        })
      }
      return read.call(this, key)
    }
  })
  await page.locator('.cloud-row button').first().click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(cell(2)).not.toContainText('C')
  await file(page, 'Online puzzles')
  await page.waitForFunction(() => !!window.releaseLink)
  await expect(button(page, 'Remove').first()).toBeDisabled()
  await page.evaluate(() => window.releaseLink())
  page.once('dialog', (d) => d.accept())
  await button(page, 'Remove').first().click()
  await expect(page.locator('.cloud-row')).toHaveCount(1)
  await button(page, 'Close').click()
  await expect(cell(1)).toContainText('B')
  await expect(page.getByRole('status')).toHaveText('Saved on this device')
})
