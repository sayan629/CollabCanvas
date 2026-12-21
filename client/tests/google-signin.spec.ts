import { test, expect } from '@playwright/test'

test('Google callback exchanges a credential and restores the session', async ({ page }) => {
  test.skip(process.env.TEST_GOOGLE_UI !== '1', 'Run with TEST_GOOGLE_UI=1 for the GIS adapter')
  let signedIn = false
  const user = { id: 'test-user', name: 'Google Tester', email: 'tester@example.com', imageUrl: 'https://example.com/avatar.png' }
  await page.route('https://example.com/avatar.png', route => route.fulfill({
    contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36"><circle cx="18" cy="18" r="18" fill="green"/></svg>',
  }))
  await page.route('https://accounts.google.com/gsi/client', route => route.fulfill({
    contentType: 'application/javascript',
    body: `window.google = { accounts: { id: {
      initialize: function(options) { window.testGoogleCallback = options.callback },
      renderButton: function(element) {
        var button = document.createElement('button');
        button.textContent = 'Google test sign-in';
        button.onclick = function() { window.testGoogleCallback({ credential: 'test-credential' }) };
        element.appendChild(button);
      }
    } } }`,
  }))
  await page.route('**/api/auth/google', async route => {
    expect(route.request().postDataJSON()).toEqual({ credential: 'test-credential' })
    signedIn = true
    await route.fulfill({ json: { user } })
  })
  await page.route('**/api/auth/me', route => route.fulfill({ status: signedIn ? 200 : 401, json: { user } }))
  await page.route('**/api/auth/logout', route => { signedIn = false; return route.fulfill({ json: { success: true } }) })
  await page.goto('/login')
  await page.getByRole('button', { name: 'Google test sign-in' }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
  await expect(page.locator('.sidebar-user .user-avatar img')).toHaveAttribute('src', user.imageUrl)
  await expect(page.locator('.sidebar-user').getByRole('button', { name: 'Log out' })).toBeVisible()
  await expect(page.locator('.sidebar-bottom').getByRole('button', { name: /theme/ })).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Welcome, Google Tester.' })).toBeVisible()
  await expect(page.locator('.sidebar-user .user-avatar img')).toHaveAttribute('src', user.imageUrl)
  await page.getByRole('button', { name: 'Log out' }).click()
  await expect.poll(() => signedIn).toBe(false)
})
