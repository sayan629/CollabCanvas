import { test, expect } from '@playwright/test'

test('a direct invitation link survives registration and can be accepted', async ({ page }) => {
  const token = 'a'.repeat(43)
  const boardId = '1'.repeat(24)
  await page.route('**/api/v1/invitations/' + token, route =>
    route.fulfill({ json: { invitation: { title: 'Planning board', role: 'editor' } } }))
  await page.route('**/api/v1/invitations/' + token + '/accept', route =>
    route.fulfill({ json: { board: { id: boardId } } }))
  await page.goto('/join/' + token)
  await expect(page).toHaveURL(/auth=login/)
  await page.getByRole('button', { name: 'Create an account' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Name', { exact: true }).fill('Invitee')
  await dialog.getByLabel('Email', { exact: true }).fill('invitee@example.com')
  await dialog.getByLabel('Password', { exact: true }).fill('Canvas123')
  await dialog.getByLabel('Confirm password', { exact: true }).fill('Canvas123')
  await dialog.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL(new RegExp('/join/' + token + '$'))
  await expect(page.getByRole('heading', { name: 'Planning board' })).toBeVisible()
  await expect(page.getByText('You have been invited to join as editor.')).toBeVisible()
  await page.getByRole('button', { name: 'Accept invitation' }).click()
  await expect(page).toHaveURL(new RegExp('/boards/' + boardId + '$'))
})

test('existing members can open the board from an invitation', async ({ page }) => {
  const token = 'b'.repeat(43)
  const boardId = '2'.repeat(24)
  await page.goto('/register')
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Name', { exact: true }).fill('Member')
  await dialog.getByLabel('Email', { exact: true }).fill('member@example.com')
  await dialog.getByLabel('Password', { exact: true }).fill('Canvas123')
  await dialog.getByLabel('Confirm password', { exact: true }).fill('Canvas123')
  await dialog.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
  await page.route('**/api/v1/invitations/' + token, route => route.fulfill({
    json: { invitation: { title: 'Planning board', role: 'editor', boardId, currentRole: 'editor' } },
  }))
  await page.goto('/join/' + token)
  await expect(page.getByText('You already have access as editor.')).toBeVisible()
  await page.getByRole('button', { name: 'Open board' }).click()
  await expect(page).toHaveURL(new RegExp('/boards/' + boardId + '$'))
})
