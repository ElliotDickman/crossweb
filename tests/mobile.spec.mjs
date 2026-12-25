import { create } from '../src/model.ts'
import { playGrid } from '../src/solve.ts'
import { test, expect, devices } from '@playwright/test'
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })
const active = (p) => p.locator('[role=gridcell][tabindex="0"]')
const cell = (p, i) => p.getByRole('gridcell').nth(i)
async function tapMenu(p, menu, label) {
  await p.locator('nav').getByRole('button', { name: menu, exact: true }).tap()
  await p
    .locator('.menu button')
    .filter({ hasText: new RegExp('^' + label) })
    .first()
    .tap()
}
async function viewport(p, height, top = 0) {
  await p.evaluate(
    ({ height, top }) => {
      const v = window.visualViewport
      Object.defineProperties(v, {
        height: { value: height, configurable: true },
        offsetTop: { value: top, configurable: true },
      })
      v.dispatchEvent(new Event('resize'))
      v.dispatchEvent(new Event('scroll'))
    },
    { height, top },
  )
  await expect
    .poll(() => p.locator('main').evaluate((el) => el.getBoundingClientRect().height))
    .toBe(height)
}
async function inside(el, top, height) {
  await expect
    .poll(async () => {
      const b = await el.boundingBox()
      return b && b.y >= top - 1 && b.y + b.height <= top + height + 1 && b.width > 0 && b.height > 0
    })
    .toBe(true)
}
test.beforeEach(async ({ page: p }) => {
  await p.goto('/')
  await expect(cell(p, 224)).toBeAttached()
})
test('touch grid text, keyboard resize and Done', async ({ page: p }, info) => {
  const input = p.locator('.grid-input')
  if (info.project.name === 'chromium') await p.screenshot({ path: 'test-results/phone.png' })
  await cell(p, 1).tap()
  await expect(input).toBeFocused()
  await viewport(p, 446, 22)
  await p.keyboard.insertText('C')
  await expect(cell(p, 1)).toContainText('C')
  await expect(cell(p, 2)).toHaveAttribute('tabindex', '0')
  await p.keyboard.insertText('A')
  await p.keyboard.insertText('T')
  await expect(cell(p, 4)).toHaveAttribute('tabindex', '0')
  await p.keyboard.press('Backspace')
  await expect(cell(p, 3)).toHaveAttribute('tabindex', '0')
  await p.keyboard.press('Backspace')
  await expect(cell(p, 3)).not.toContainText('T')
  await expect(input).toBeFocused()
  await cell(p, 224).tap()
  await viewport(p, 322, 40)
  await inside(active(p), 40, 322)
  if (info.project.name === 'chromium') await p.screenshot({ path: 'test-results/typing.png' })
  await p.getByRole('button', { name: 'Done', exact: true }).tap()
  await viewport(p, 844)
  await expect(cell(p, 224)).toBeFocused()
  await expect(input).not.toBeFocused()
  await p.getByRole('button', { name: 'Keyboard', exact: true }).tap()
  await expect(input).toBeFocused()
  await p.keyboard.press('Enter')
  await expect(active(p)).toBeFocused()
})
test('tap dialog and filter retain focus while the keyboard opens and closes', async ({
  page: p,
}, info) => {
  await tapMenu(p, 'Clues', 'Edit clue')
  const text = p.locator('dialog textarea')
  await text.tap()
  await viewport(p, 330, 58)
  await text.fill('Do not lose this draft')
  await inside(text, 58, 330)
  const ok = p.getByRole('button', { name: 'OK', exact: true })
  await inside(ok, 58, 330)
  if (info.project.name === 'chromium') await p.screenshot({ path: 'test-results/dialog.png' })
  await viewport(p, 844)
  await expect(text).toBeFocused()
  await expect(text).toHaveValue('Do not lose this draft')
  await ok.tap()
  await expect(p.locator('.current')).toContainText('Do not lose this draft')
  const filter = p.getByLabel('Filter Words')
  await filter.tap()
  await viewport(p, 397, 16)
  await filter.fill('CA')
  await expect(filter).toBeFocused()
  await inside(filter, 16, 397)
  await viewport(p, 844)
  await expect(filter).toHaveValue('CA')
  await expect(filter).toBeFocused()
})
test('small phone and landscape menus, typing and rotation', async ({ page: p }, info) => {
  await p.setViewportSize({ width: 320, height: 568 })
  await expect(p.locator('nav')).toHaveJSProperty('scrollLeft', 0)
  if (info.project.name === 'chromium') await p.screenshot({ path: 'test-results/small.png' })
  await tapMenu(p, 'View', 'Zoom in')
  await p.setViewportSize({ width: 844, height: 390 })
  await tapMenu(p, 'Words', 'Search words')
  const query = p.getByLabel('Pattern', { exact: true })
  await query.tap()
  await viewport(p, 195)
  await query.fill('CA*')
  await expect(query).toBeFocused()
  await inside(query, 0, 195)
  if (info.project.name === 'chromium') await p.screenshot({ path: 'test-results/landscape.png' })
  await viewport(p, 390)
  await expect(p.locator('.candidate')).toHaveCount(4)
})
test('zoom controls keep typing active and fit restores the grid', async ({ page: p }) => {
  const grid = p.getByRole('grid')
  const width = async () => (await grid.boundingBox()).width
  const original = await width()
  await cell(p, 112).tap()
  await viewport(p, 440)
  const fitted = await width()
  await p.getByRole('button', { name: 'Zoom in', exact: true }).tap()
  await expect.poll(width).toBeGreaterThan(fitted)
  await expect(p.locator('.grid-input')).toBeFocused()
  await inside(active(p), 0, 440)
  await p.keyboard.insertText('M')
  await expect(cell(p, 112)).toContainText('M')
  await p.getByRole('button', { name: 'Zoom out', exact: true }).tap()
  await p.getByRole('button', { name: 'Done', exact: true }).tap()
  await viewport(p, 844)
  await p.locator('main>header').getByRole('button', { name: 'Fit grid', exact: true }).tap()
  await expect.poll(width).toBe(original)
})
test('pinch, pan and block tool keep separate gestures', async ({ page: p, browserName }) => {
  const grid = p.getByRole('grid')
  const width = async () => (await grid.boundingBox()).width
  const original = await width()
  const cdp = browserName === 'chromium' ? await p.context().newCDPSession(p) : null
  async function pinch() {
    const box = await grid.boundingBox()
    const y = Math.max(140, box.y + 100)
    if (cdp) {
      const points = (span) => [1, -1].map((sign, i) => ({ x: 190 + sign * span, y, id: i + 1 }))
      for (const span of [32, 50, 70, 90])
        await cdp.send('Input.dispatchTouchEvent', {
          type: span === 32 ? 'touchStart' : 'touchMove',
          touchPoints: points(span),
        })
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    } else
      await grid.evaluate((el, y) => {
        const fire = (type, pointerId, clientX) =>
          el
            .querySelector('button')
            .dispatchEvent(
              new PointerEvent(type, {
                bubbles: true,
                cancelable: true,
                pointerType: 'touch',
                pointerId,
                clientX,
                clientY: y,
                button: 0,
              }),
            )
        fire('pointerdown', 1, 158)
        fire('pointerdown', 2, 222)
        fire('pointermove', 1, 100)
        fire('pointermove', 2, 280)
        fire('pointerup', 2, 280)
        fire('pointerup', 1, 100)
      }, y)
  }
  await pinch()
  await expect.poll(width).toBeGreaterThan(original * 1.5)
  await expect(p.locator('.grid-input')).not.toBeFocused()
  await expect.poll(() => p.locator('.board').evaluate((el) => el.scrollLeft)).toBeLessThan(10)
  if (cdp) {
    for (const x of [270, 220, 170, 120])
      await cdp.send('Input.dispatchTouchEvent', {
        type: x === 270 ? 'touchStart' : 'touchMove',
        touchPoints: [{ x, y: 220, id: 1 }],
      })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect.poll(() => p.locator('.board').evaluate((el) => el.scrollLeft)).toBeGreaterThan(90)
    await expect(p.locator('.grid-input')).not.toBeFocused()
  }
  await p.getByRole('button', { name: 'Fit grid', exact: true }).tap()
  await p.getByRole('button', { name: 'Block tool', exact: true }).tap()
  await pinch()
  await expect.poll(width).toBeGreaterThan(original * 1.5)
  await expect(p.locator('.black')).toHaveCount(0)
  await expect(p.locator('.preview')).toHaveCount(0)
})
test('phone browser profile: edit, dismiss and reopen without losing position', async ({
  browser,
  browserName,
}) => {
  const context = await browser.newContext(
    browserName === 'firefox'
      ? { viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: 3 }
      : devices['iPhone 13'],
  )
  try {
    const p = await context.newPage()
    await p.goto('http://127.0.0.1:5187')
    await expect(cell(p, 0)).toBeVisible()
    await cell(p, 0).tap()
    const field = p.locator('.grid-input')
    await expect(field).toBeFocused()
    await viewport(p, 400, 42)
    await p.keyboard.insertText('A')
    await expect(cell(p, 1)).toHaveAttribute('tabindex', '0')
    await cell(p, 1).tap()
    await expect(active(p)).toHaveAttribute('aria-label', /Down/)
    await p.keyboard.insertText('B')
    await expect(cell(p, 16)).toHaveAttribute('tabindex', '0')
    await field.blur()
    await viewport(p, 844)
    await expect(field).not.toBeFocused()
    await p.getByText('Keyboard', { exact: true }).tap()
    await viewport(p, 420, 12)
    await p.keyboard.insertText('C')
    await expect(cell(p, 16)).toContainText('C')
    await p.getByText('Done', { exact: true }).tap()
    await viewport(p, 844)
    await expect(active(p)).toBeFocused()
    await tapMenu(p, 'Clues', 'Edit clue')
    const text = p.locator('dialog textarea')
    await text.tap()
    await expect(text).toHaveCSS('font-size', '16px')
    await viewport(p, 290, 64)
    await text.fill('Keep me')
    await inside(text, 64, 290)
    await p.getByRole('button', { name: 'OK', exact: true }).tap()
    await viewport(p, 844)
    await expect(p.locator('.current')).toContainText('Keep me')
  } finally {
    await context.close()
  }
})

test.describe('phone solver', () => {
  test.use({ userAgent: devices['iPhone 13'].userAgent })
  test('shared solver selects without an input and swaps the clue list for keys', async ({ page: p }) => {
    const puzzle = playGrid(create(15, 15))
    const token = '00000000-0000-0000-0000-000000000000'
    await p.route('**/api/puzzles?play=*', (route) => route.fulfill({ json: { puzzle, revision: 1 } }))
    await p.goto('/?solve=' + token)
    await cell(p, 1).tap()
    await expect(cell(p, 1)).toBeFocused()
    await expect(p.locator('.solver input')).toHaveCount(0)
    const button = (name) => p.getByRole('button', { name, exact: true })
    const grid = p.getByRole('grid')
    const before = await grid.boundingBox()
    await expect(p.locator('.solve-entry > .solve-clue + .solve-keys')).toBeVisible()
    await button('A').tap()
    await expect(cell(p, 1)).toContainText('A')
    await expect(active(p)).toHaveAttribute('data-index', '2')
    await expect(p.locator('.solver aside')).toBeHidden()
    expect(await grid.boundingBox()).toEqual(before)
    await button('Done').tap()
    await expect(p.locator('.solver aside')).toBeVisible()
    await button('Keyboard').tap()
    await expect(p.locator('.solve-entry > .solve-clue + .solve-keys')).toBeVisible()
  })
})

test('narrow touch desktop uses physical keys in the solver', async ({ page: p }) => {
  const puzzle = playGrid(create(15, 15))
  await p.route('**/api/puzzles?play=*', (route) => route.fulfill({ json: { puzzle, revision: 1 } }))
  await p.goto('/?solve=00000000-0000-0000-0000-000000000000')
  await cell(p, 1).click()
  await expect(p.locator('.solve-keyboard')).toHaveCount(0)
  await p.keyboard.type('CAT')
  await expect(cell(p, 3)).toContainText('T')
})

test('shared solves survive updates and recover older revision saves', async ({ page: p }) => {
  const token = '00000000-0000-0000-0000-000000000001'
  const puzzle = playGrid(create(15, 15))
  puzzle.entries[0].clue = 'House pet'
  let revision = 5
  await p.route('**/api/puzzles?play=*', (route) => route.fulfill({ json: { puzzle, revision } }))
  await p.goto('/?solve=' + token)
  await cell(p, 1).click()
  await p.evaluate((id) => {
    const answers = Array(225).fill('')
    answers[1] = 'C'
    localStorage.setItem('solve:' + id + ':2', JSON.stringify(answers))
  }, token)
  await p.reload()
  await expect(cell(p, 1)).toContainText('C')
  await cell(p, 2).click()
  await p.keyboard.type('AT')
  await expect(cell(p, 3)).toContainText('T')
  revision = 8
  puzzle.entries[0].clue = 'Pet that purrs'
  await p.reload()
  await expect(p.locator('.solve-clue')).toContainText('Pet that purrs')
  await expect(cell(p, 1)).toContainText('C')
  await expect(cell(p, 3)).toContainText('T')
})

test('check menu stays clear of the keypad and preserves saved letters', async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 664 },
    hasTouch: true,
    userAgent: devices['iPhone 13'].userAgent,
  })
  try {
    const p = await context.newPage()
    const token = '00000000-0000-0000-0000-000000000002'
    const key = 'solve:' + token + ':15x15'
    const saved = Array(225).fill('')
    saved[0] = 'C'
    saved[1] = 'A'
    saved[17] = 'HEART'
    // This is the storage format of the release before the check menu.
    await p.addInitScript(({ key, saved }) => localStorage.setItem(key, JSON.stringify(saved)), { key, saved })
    const guesses = []
    await p.route('**/api/puzzles?play=*', (route) => {
      if (route.request().method() === 'GET')
        return route.fulfill({ json: { puzzle: playGrid(create(15, 15)), revision: 1 } })
      guesses.push(route.request().postDataJSON())
      return route.fulfill({ json: { correct: false, incorrect: [1] } })
    })
    await p.goto('/?solve=' + token)
    await expect(cell(p, 17)).toContainText('HEART')
    const button = (name) => p.getByRole('button', { name, exact: true })
    await expect(p.locator('footer').getByRole('button', { name: /Check|Puzzle/ })).toHaveCount(0)
    const menu = await button('Check').boundingBox()
    const keys = await p.locator('.solve-keys').boundingBox()
    expect(keys.y - menu.y - menu.height).toBeGreaterThan(200)
    for (const [name, count] of [
      ['Check square', 1],
      ['Check word', 2],
      ['Check puzzle', 3],
    ]) {
      await cell(p, 1).tap()
      await button('Check').tap()
      await inside(button(name), 0, 664)
      await button(name).tap()
      await expect(button(name)).toHaveCount(0)
      await expect(cell(p, 1)).toHaveAttribute('aria-invalid', 'true')
      await expect(cell(p, 1)).toBeFocused()
      await expect.poll(() => guesses.at(-1)?.filter(Boolean).length).toBe(count)
      if (name === 'Check square') await cell(p, 0).tap()
    }
    expect(guesses).toHaveLength(3)
    expect(await p.evaluate((key) => JSON.parse(localStorage.getItem(key)), key)).toEqual(saved)
    await button('Check').tap()
    await cell(p, 220).tap()
    await expect(button('Check puzzle')).toHaveCount(0)
    expect(guesses).toHaveLength(3)
  } finally {
    await context.close()
  }
})

test('check menu works from the keyboard', async ({ page: p }) => {
  await p.route('**/api/puzzles?play=*', (route) =>
    route.fulfill({
      json:
        route.request().method() === 'GET'
          ? { puzzle: playGrid(create(15, 15)), revision: 1 }
          : { correct: false, incorrect: [] },
    }),
  )
  await p.goto('/?solve=00000000-0000-0000-0000-000000000003')
  await cell(p, 1).click()
  await p.keyboard.type('CAT')
  const button = (name) => p.getByRole('button', { name, exact: true })
  await button('Check').focus()
  await p.keyboard.press('ArrowUp')
  await expect(button('Check puzzle')).toBeFocused()
  // The current square is blank, so its command is not available.
  await p.keyboard.press('ArrowDown')
  await expect(button('Check word')).toBeFocused()
  await p.keyboard.press('Escape')
  await expect(button('Check')).toBeFocused()
  await expect(button('Check word')).toHaveCount(0)
  await p.keyboard.press('ArrowDown')
  await p.keyboard.press('Enter')
  await expect(active(p)).toBeFocused()
  await expect(p.getByRole('status')).toContainText('1 Across')
})
