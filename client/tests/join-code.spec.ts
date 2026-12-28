import { test, expect } from '@playwright/test'

test('dashboard joins a board with a four-digit session code', async ({ page }) => {
  await page.goto('/register')
  const registration = page.getByRole('dialog')
  await registration.getByLabel('Name', { exact: true }).fill('Code Guest')
  await registration.getByLabel('Email', { exact: true }).fill('code-guest@example.com')
  await registration.getByLabel('Password', { exact: true }).fill('Canvas123')
  await registration.getByLabel('Confirm password', { exact: true }).fill('Canvas123')
  await registration.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
  await page.route('**/api/v1/join/code', async route => {
    expect(route.request().postDataJSON()).toEqual({ code: '0042' })
    await route.fulfill({ json: { board: { id: '1'.repeat(24) } } })
  })
  await page.getByRole('button', { name: 'Join board' }).click()
  const join = page.getByRole('dialog')
  await join.getByRole('button', { name: 'Join board' }).click()
  await expect(join.getByRole('alert')).toHaveText('Enter the four-digit code.')
  await join.getByLabel('Session code').fill('0042')
  await join.getByRole('button', { name: 'Join board' }).click()
  await expect(page).toHaveURL(new RegExp('/boards/' + '1'.repeat(24) + '$'))
})
