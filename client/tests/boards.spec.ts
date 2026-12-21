import { test, expect, type Page } from '@playwright/test'

async function signUp(page: Page) {
  await page.goto('/register')
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Name', { exact: true }).fill('Studio')
  await dialog.getByLabel('Email', { exact: true }).fill('studio@example.com')
  await dialog.getByLabel('Password', { exact: true }).fill('Canvas123')
  await dialog.getByLabel('Confirm password', { exact: true }).fill('Canvas123')
  await dialog.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
  await expect(page.getByRole('heading', { name: 'Welcome, Studio.' })).toBeVisible()
}
async function allBoards(page: Page) {
  await page.getByRole('button', { name: 'All boards', exact: true }).click()
  await expect(page).toHaveURL(/view=All/)
  await expect(page.getByRole('heading', { name: 'Recently opened' })).toHaveCount(0)
}
async function menu(page: Page, title: string) {
  await page.getByLabel('Actions for ' + title, { exact: true }).click()
}

test('create, rename, duplicate, favorite, delete and persist', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  await signUp(page)
  await page.getByRole('button', { name: 'Create board', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Board name').fill('Workshop')
  await dialog.getByLabel(/Description/).fill('Planning session')
  await dialog.getByRole('button', { name: 'carbon' }).click()
  await dialog.getByRole('button', { name: 'Create board' }).click()
  await expect(page.getByRole('heading', { name: 'Workshop' })).toBeVisible()
  await page.getByRole('link', { name: /Back to workspace/ }).click()
  await allBoards(page)
  await menu(page, 'Workshop')
  await page.getByRole('button', { name: 'Rename', exact: true }).click()
  await dialog.getByLabel('Board name').fill('Workshop revised')
  await dialog.getByRole('button', { name: 'Save name' }).click()
  await menu(page, 'Workshop revised')
  await page.getByRole('button', { name: 'Duplicate', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText(/Board duplicated/)
  await page.getByRole('button', { name: 'Add to favorites: Workshop revised', exact: true }).click()
  await page.getByRole('button', { name: 'Favorites', exact: true }).first().click()
  await expect(page.getByRole('button', { name: 'Remove from favorites: Workshop revised' })).toBeVisible()
  await page.getByRole('button', { name: 'Remove from favorites: Workshop revised' }).click()
  await allBoards(page)
  await menu(page, 'Workshop revised (copy)')
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(dialog.getByText('Workshop revised (copy)')).toBeVisible()
  await dialog.getByRole('button', { name: 'Delete board' }).click()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Open Workshop revised', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Open Workshop revised (copy)', exact: true })).toHaveCount(0)
  expect(errors).toEqual([])
})

test('search, filters, sorting and role restrictions', async ({ page }) => {
  await signUp(page)
  await allBoards(page)
  await page.getByLabel('Search boards').fill('Sam Rivera')
  await expect(page.getByRole('button', { name: 'Open Launch planning' })).toBeVisible()
  await page.getByLabel('Search boards').fill('no such board')
  await expect(page.getByText('No matching boards')).toBeVisible()
  await page.getByRole('button', { name: 'Clear search' }).click()
  await page.getByLabel('Sort boards').selectOption('Alphabetical')
  await expect(page.locator('.board-card .board-title').first()).toHaveText('Brand exploration')
  await page.getByRole('button', { name: 'Shared with me', exact: true }).first().click()
  await menu(page, 'Brand exploration')
  await expect(page.getByText('View only')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Delete', exact: true })).toHaveCount(0)
  await menu(page, 'Brand exploration')
  await menu(page, 'Launch planning')
  await expect(page.getByRole('button', { name: 'Duplicate', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Rename', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'My boards', exact: true }).first().click()
  await menu(page, 'Product vision')
  await expect(page.getByRole('button', { name: 'Rename', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Delete', exact: true })).toBeVisible()
})

test('invalid stored data is preserved and reported', async ({ page }) => {
  await signUp(page)
  await expect(page.getByRole('button', { name: 'Open Product vision' }).first()).toBeVisible()
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find(k => k.startsWith('collabcanvas-boards-v1:'))!
    localStorage.setItem(key, '{"invalid":true}')
  })
  await page.reload()
  await expect(page.getByRole('alert')).toContainText('invalid')
  expect(await page.evaluate(() => Object.entries(localStorage).find(([k]) => k.startsWith('collabcanvas-boards-v1:'))?.[1])).toBe('{"invalid":true}')
})

test('dashboard theme and keyboard navigation', async ({ page }) => {
  await signUp(page)
  await page.getByRole('button', { name: 'Switch to dark theme' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: 'Open navigation' }).click()
  await expect(page.getByRole('button', { name: 'Close navigation' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Open navigation' })).toBeFocused()
})

for (const width of [375, 390, 768, 1024, 1280, 1440]) {
  test(`dashboard responsive at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await signUp(page)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    if (width <= 900) {
      await page.getByRole('button', { name: 'Open navigation' }).click()
      await page.getByRole('navigation', { name: 'Workspace navigation' }).getByRole('button', { name: 'Favorites' }).click()
      await expect(page.getByRole('heading', { name: 'Favorites' })).toBeVisible()
    } else {
      await page.getByRole('navigation', { name: 'Workspace navigation' }).getByRole('button', { name: 'Favorites' }).click()
    }
  })
}
