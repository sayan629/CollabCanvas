import { test, expect } from '@playwright/test'

test('footer Get started opens registration', async ({ page }) => {
  await page.goto('/')
  await page.locator('#get-started').getByRole('button', { name: 'Get started' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page.getByRole('dialog').getByLabel('Name', { exact: true })).toBeVisible()
})

test('landing preview and account UI', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Ideas in motion.' })).toBeVisible()
  await page.getByRole('button', { name: 'Note', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Note', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('img', { name: /Interactive sample whiteboard/ }).click()
  await page.getByRole('button', { name: 'Reset preview' }).click()
  await page.getByRole('button', { name: 'Start creating' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByRole('button', { name: /Switch to/ }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  expect(errors).toEqual([])
})

test('marquee pauses on hover and resumes on exit', async ({ page }) => {
  await page.goto('/')
  const marquee = page.locator('.marquee')
  const track = page.locator('.marquee-track')
  await marquee.hover()
  await expect(track).toHaveCSS('animation-play-state', 'paused')
  await page.getByRole('heading', { name: 'Ideas in motion.' }).hover()
  await expect(track).toHaveCSS('animation-play-state', 'running')
})

test('account dialogs fit and reveal passwords', async ({ page }) => {
  await page.setViewportSize({ width: 460, height: 570 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Start creating' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  expect(await dialog.evaluate(el => el.scrollHeight <= el.clientHeight)).toBe(true)
  await dialog.getByRole('button', { name: 'Show password', exact: true }).click()
  await expect(dialog.locator('[name="password"]')).toHaveAttribute('type', 'text')
  await dialog.getByRole('button', { name: 'Show confirm password' }).click()
  await expect(dialog.locator('[name="confirm"]')).toHaveAttribute('type', 'text')
  await dialog.getByRole('button', { name: 'Already have an account? Log in' }).click()
  await dialog.getByRole('button', { name: 'Show password', exact: true }).click()
  await expect(dialog.locator('[name="password"]')).toHaveAttribute('type', 'text')
})

for (const width of [375, 768, 1440]) {
  test(`landing fits ${width}px with reduced motion`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Ideas in motion.' })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.getByRole('link', { name: 'How it works' }).last().click()
    await expect(page.getByRole('heading', { name: 'Make space for ideas.' })).toBeVisible()
  })
}
