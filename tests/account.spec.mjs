import { test, expect } from '@playwright/test'

test('account signup, session, sign-out and failed sign-in preserve local edits', async ({ page }) => {
  const user = { id: 'fixture', name: 'Test', email: 'test@example.com', emailVerified: false }
  let signedIn = false
  let signups = 0
  await page.route('**/test-auth/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/get-session'))
      return route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify(
          signedIn ? { user, session: { userId: user.id, expiresAt: '2099-01-01T00:00:00Z' } } : null,
        ),
      })
    if (path.endsWith('/sign-up/email')) {
      const data = route.request().postDataJSON()
      expect(data.email).toBe(user.email)
      expect(data.name).toBe(user.name)
      signups++
      signedIn = true
      return route.fulfill({ json: { user, token: 'fixture' } })
    }
    if (path.endsWith('/sign-out')) {
      signedIn = false
      return route.fulfill({ json: { success: true } })
    }
    return route.fulfill({
      status: 401,
      json: { code: 'INVALID_EMAIL_OR_PASSWORD', message: 'Private error' },
    })
  })
  const button = (name) => page.getByRole('button', { name, exact: true })
  const open = async () => {
    await button('File').click()
    await button('Account').click()
  }
  const dialog = page.getByRole('dialog')
  await page.goto('/')
  await page.getByRole('gridcell').first().press('C')
  await open()
  await button('Create account').click()
  await dialog.getByLabel('Name').fill(user.name)
  await dialog.getByLabel('Email').fill(user.email)
  const password = dialog.getByLabel('Password')
  await password.fill('short')
  await password.press('Enter')
  expect(signups).toBe(0)
  await password.fill('fixture-only')
  await password.press('Enter')
  await expect(button('Sign out')).toBeEnabled()
  expect(signups).toBe(1)
  await page.reload()
  await expect(button('Manage account')).toHaveText('T')
  await button('Manage account').click()
  await expect(dialog).toContainText(user.email)
  await button('Sign out').click()
  await dialog.getByLabel('Email').fill(user.email)
  await password.fill('wrong-password')
  await button('Sign in').click()
  await expect(dialog.getByRole('alert')).toContainText('Cannot sign in')
  await expect(dialog).not.toContainText('Private error')
  await page.keyboard.press('Escape')
  await expect(button('Manage account')).toHaveText('')
  await expect(page.getByRole('gridcell').first()).toContainText('C')
  await expect(page.locator('[role=gridcell][tabindex="0"]')).toBeFocused()
})
