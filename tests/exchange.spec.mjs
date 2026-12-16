import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { create, edit, paste } from '../src/model.ts'
import { writePuz } from '../src/puz.ts'
import { writeXml } from '../src/xml.ts'
export const menu = async (p, k, c) => {
  await p.locator('nav').getByRole('button', { name: k, exact: true }).click()
  await p
    .locator('.menu button')
    .filter({ hasText: new RegExp('^' + c) })
    .first()
    .click()
}
export const load = async (p, buffer, name = 'sample.crossweb') => {
  await p
    .locator('input[type=file]')
    .first()
    .setInputFiles({ name, mimeType: 'application/octet-stream', buffer: Buffer.from(buffer) })
}
export async function start(p, project) {
  await p.goto('/')
  await expect(p.locator('[role=gridcell]')).toHaveCount(225)
  if (project) {
    await load(p, JSON.stringify(project))
    await expect(p.getByRole('status')).toHaveText('Saved on this device')
  }
}
export async function file(p, fn) {
  const event = p.waitForEvent('download')
  await fn()
  return readFile(await (await event).path())
}
for (const format of ['PUZ', 'CCXML'])
  test(format + ' import edit download reopen', async ({ page: p }) => {
    const project = edit(create(3, 3, 'Café'), (d) => {
      paste(d, 0, 'across', 'CAT\nARE\nTEN')
      d.entries[0].clue = 'A & B'
      d.cells[2].circle = true
    })
    const bytes = format === 'PUZ' ? writePuz(project) : writeXml(project)
    await start(p)
    await load(p, bytes, 'example.' + format)
    await expect(p.locator('.current')).toContainText('A & B')
    await expect(p.getByRole('status')).toHaveText('Saved on this device')
    expect(await file(p, () => menu(p, 'File', 'Download original'))).toEqual(Buffer.from(bytes))
    await p.keyboard.press('Z')
    await menu(p, 'Clues', 'Edit clue')
    await p.locator('textarea').fill('Changed <&>')
    await p.locator('dialog .primary').click()
    await menu(p, 'Export', format)
    const out = await file(p, () => p.locator('dialog .primary').click())
    await load(p, out, 'copy.' + format)
    await expect(p.locator('.current')).toContainText('Changed <&>')
    await expect(p.locator('[role=gridcell]').first()).toContainText('Z')
    await expect(p.locator('.circle')).toHaveCount(1)
    for (const bad of [
      '<!DOCTYPE foo><x/>',
      '<x>',
      writeXml(project).replace('solution="C"', ''),
      writeXml(project).replace('word="1"', 'word="901"'),
    ]) {
      await load(p, bad)
      await expect(p.getByText(/Cannot open/)).toBeVisible()
      await expect(p.locator('.current')).toContainText('Changed <&>')
    }
  })
