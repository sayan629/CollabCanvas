import { test, expect } from '@playwright/test'

test('theme, controls and keyboard focus', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/design-system')
  await expect(page.getByRole('heading', { name: 'Design system.' })).toBeVisible()
  await page.getByRole('button', { name: /Switch to/ }).click()
  const theme = await page.locator('html').getAttribute('data-theme')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme!)
  await page.getByRole('button', { name: 'Primary' }).click()
  await expect(page.getByRole('status')).toHaveText('Primary selected')
  await page.getByLabel('Workspace name').fill('Studio')
  await expect(page.getByLabel('Workspace name')).toHaveValue('Studio')
  await page.getByRole('button', { name: 'Primary' }).focus()
  await expect(page.getByRole('button', { name: 'Primary' })).toBeFocused()
  expect(errors).toEqual([])
})

for (const width of [375, 768, 1024, 1440]) {
  test(`responsive layout at ${width}px with reduced motion`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/design-system')
    await expect(page.getByRole('heading', { name: 'Component library' })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await page.getByRole('button', { name: /Switch to/ }).click()
    await expect(page.getByRole('button', { name: /Switch to/ })).toBeVisible()
  })
}
