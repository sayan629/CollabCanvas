import { test, expect, type Page } from '@playwright/test'

async function enterBoard(page: Page, title = 'Product vision') {
  await page.goto('/register')
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Name', { exact: true }).fill('Studio')
  await dialog.getByLabel('Email', { exact: true }).fill('studio@example.com')
  await dialog.getByLabel('Password', { exact: true }).fill('Canvas123')
  await dialog.getByLabel('Confirm password', { exact: true }).fill('Canvas123')
  await dialog.getByRole('button', { name: 'Create account' }).click()
  await page.getByRole('button', { name: `Open ${title}` }).first().click()
  await expect(page.getByRole('heading', { name: title })).toBeVisible()
  await expect(page.getByRole('status').first()).toContainText('Saved locally')
}
async function documentForBoard(page: Page) {
  return page.evaluate(() => {
    const id = location.pathname.split('/').at(-1)!
    const key = Object.keys(localStorage).find(value => value.startsWith('collabcanvas-canvas-v1:') && value.endsWith(`:${id}`))!
    return (key ? JSON.parse(localStorage.getItem(key)!) : { elements: [] }) as { elements: { id: string; type: string; x: number; y: number; w: number; h: number; assetId?: string; rotation: number }[] }
  })
}
async function chooseGeneratedImage(page: Page, width: number, height: number) {
  const base64 = await page.evaluate(size => {
    const canvas = document.createElement('canvas')
    canvas.width = size.width; canvas.height = size.height
    canvas.getContext('2d')!.fillRect(0, 0, size.width, size.height)
    return canvas.toDataURL('image/png').split(',')[1]
  }, { width, height })
  await page.locator('.image-dialog input[type="file"]').setInputFiles({ name: 'sample.png', mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') })
}

test('image preview, aspect ratio, IndexedDB blob, reload and deletion', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await enterBoard(page)
  await page.getByRole('button', { name: 'Insert image' }).click()
  await chooseGeneratedImage(page, 200, 100)
  await expect(page.getByText('200 × 100 pixels')).toBeVisible()
  await expect(page.getByRole('img', { name: 'Preview of sample.png' })).toBeVisible()
  await page.getByRole('button', { name: 'Place on canvas' }).click()
  await expect.poll(async () => (await documentForBoard(page)).elements.length).toBe(1)
  const image = (await documentForBoard(page)).elements[0]
  expect(image.type).toBe('image')
  expect(image.w / image.h).toBe(2)
  const blob = await page.evaluate(async assetId => {
    const id = location.pathname.split('/').at(-1)!
    const userId = Object.keys(localStorage).find(key => key.startsWith('collabcanvas-boards-v1:'))!.split(':')[1]
    const db = await new Promise<IDBDatabase>((resolve, reject) => { const request = indexedDB.open('collabcanvas-preview-v1'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error) })
    const result = await new Promise<Blob | undefined>((resolve, reject) => { const request = db.transaction('images').objectStore('images').get(`${userId}:${id}:${assetId}`); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error) })
    db.close()
    return { size: result?.size, type: result?.type }
  }, image.assetId)
  expect(blob.type).toBe('image/png')
  expect(blob.size).toBeGreaterThan(0)
  await page.reload()
  await expect(page.getByRole('status').first()).toContainText('Saved locally')
  expect((await documentForBoard(page)).elements[0].assetId).toBe(image.assetId)
  await expect.poll(async () => page.getByRole('img', { name: /Whiteboard canvas/ }).evaluate(canvas => {
    const surface = canvas as HTMLCanvasElement
    const pixel = surface.getContext('2d')!.getImageData(Math.floor(surface.width / 2), Math.floor(surface.height / 2), 1, 1).data
    return pixel[0] + pixel[1] + pixel[2]
  })).toBeLessThan(30)
  await page.getByLabel('Objects', { exact: true }).selectOption({ label: 'image 1' })
  await page.getByRole('button', { name: 'Focus image 1 on canvas' }).click()
  await page.keyboard.press('ArrowRight')
  await expect.poll(async () => (await documentForBoard(page)).elements[0].x).toBe(image.x + 1)
  await page.keyboard.press('Delete')
  await expect.poll(async () => (await documentForBoard(page)).elements.length).toBe(0)
  expect(errors).toEqual([])
})

test('image type, size and decode validation', async ({ page }) => {
  await enterBoard(page)
  await page.getByRole('button', { name: 'Insert image' }).click()
  const input = page.locator('.image-dialog input[type="file"]')
  await input.setInputFiles({ name: 'bad.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') })
  await expect(page.getByRole('alert')).toContainText('PNG, JPEG or WEBP')
  await input.setInputFiles({ name: 'huge.png', mimeType: 'image/png', buffer: Buffer.alloc(10 * 1024 * 1024 + 1) })
  await expect(page.getByRole('alert')).toContainText('10 MB')
  await input.setInputFiles({ name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('not an image') })
  await expect(page.getByRole('alert')).toContainText('could not be decoded')
  await expect(page.getByRole('button', { name: 'Place on canvas' })).toBeDisabled()
})

test('image storage failure is reported without adding an object', async ({ page }) => {
  await enterBoard(page)
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === 'images') throw new Error('simulated image quota failure')
      return original.apply(this, args)
    }
  })
  await page.getByRole('button', { name: 'Insert image' }).click()
  await chooseGeneratedImage(page, 200, 100)
  await expect(page.getByText('200 × 100 pixels')).toBeVisible()
  await page.getByRole('button', { name: 'Place on canvas' }).click()
  await expect(page.getByRole('alert')).toContainText('simulated image quota failure')
  expect((await documentForBoard(page)).elements).toHaveLength(0)
})

test('editor can place images and viewer has no insertion control', async ({ page }) => {
  await enterBoard(page, 'Launch planning')
  await expect(page.getByRole('button', { name: 'Insert image' })).toBeVisible()
  await page.getByRole('button', { name: 'Insert image' }).click()
  await chooseGeneratedImage(page, 200, 100)
  await page.getByRole('button', { name: 'Place on canvas' }).click()
  await expect.poll(async () => (await documentForBoard(page)).elements.length).toBe(1)
  await page.getByRole('link', { name: 'Back to workspace' }).click()
  await page.getByRole('button', { name: 'Open Brand exploration' }).first().click()
  await expect(page.getByRole('button', { name: 'Insert image' })).toHaveCount(0)
})

test('document write failure never reports saved', async ({ page }) => {
  await enterBoard(page)
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === 'documents') throw new Error('simulated document write failure')
      return original.apply(this, args)
    }
  })
  const box = await page.getByRole('img', { name: /Whiteboard canvas/ }).boundingBox()
  await page.getByRole('button', { name: 'Sticky note' }).click()
  await page.mouse.click(box!.x + 120, box!.y + 120)
  await page.getByRole('button', { name: 'Save text' }).click()
  await expect(page.getByRole('status').first()).toContainText('Save failed')
  await expect(page.getByRole('status').first()).not.toContainText('Saved locally')
})

test('immediate board switch preserves the newest edit', async ({ page }) => {
  await enterBoard(page)
  const box = await page.getByRole('img', { name: /Whiteboard canvas/ }).boundingBox()
  await page.getByRole('button', { name: 'Sticky note' }).click()
  await page.mouse.click(box!.x + 130, box!.y + 130)
  await page.getByRole('button', { name: 'Save text' }).click()
  await page.getByRole('link', { name: 'Back to workspace' }).click()
  await page.getByRole('button', { name: 'Open Product vision' }).first().click()
  await expect(page.getByLabel('Objects', { exact: true })).toContainText('sticky 1')
})

test('image preview URL is revoked and image resizing keeps its ratio', async ({ page }) => {
  await page.addInitScript(() => {
    const original = URL.revokeObjectURL.bind(URL)
    ;(window as unknown as { revokedPreviewUrls: string[] }).revokedPreviewUrls = []
    URL.revokeObjectURL = url => { (window as unknown as { revokedPreviewUrls: string[] }).revokedPreviewUrls.push(url); original(url) }
  })
  await enterBoard(page)
  await page.getByRole('button', { name: 'Insert image' }).click()
  await chooseGeneratedImage(page, 200, 100)
  await expect(page.getByText('200 × 100 pixels')).toBeVisible()
  await page.getByRole('button', { name: 'Place on canvas' }).click()
  await expect.poll(async () => (await documentForBoard(page)).elements.length).toBe(1)
  expect(await page.evaluate(() => (window as unknown as { revokedPreviewUrls: string[] }).revokedPreviewUrls.length)).toBeGreaterThan(0)
  const image = (await documentForBoard(page)).elements[0]
  const box = await page.getByRole('img', { name: /Whiteboard canvas/ }).boundingBox()
  await page.mouse.move(box!.x + 80 + image.x + image.w, box!.y + 65 + image.y + image.h)
  await page.mouse.down()
  await page.mouse.move(box!.x + 80 + image.x + image.w + 50, box!.y + 65 + image.y + image.h + 20)
  await page.mouse.up()
  await expect.poll(async () => (await documentForBoard(page)).elements[0].w).toBeGreaterThan(image.w)
  const resized = (await documentForBoard(page)).elements[0]
  expect(resized.w / resized.h).toBeCloseTo(2, 4)
})

test('missing local image data leaves a visible recovery warning', async ({ page }) => {
  await enterBoard(page)
  const boardUrl = page.url()
  const boardId = boardUrl.split('/').at(-1)!
  await page.getByRole('link', { name: 'Back to workspace' }).click()
  await page.evaluate(async id => {
    const userId = Object.keys(localStorage).find(key => key.startsWith('collabcanvas-boards-v1:'))!.split(':')[1]
    const document = { version: 1, elements: [{ id: 'missing', type: 'image', assetId: 'never-stored', alt: 'Missing photo', intrinsicWidth: 100, intrinsicHeight: 50, x: 20, y: 20, w: 100, h: 50, stroke: '#111418', fill: 'transparent', width: 2, fontSize: 24, opacity: 1, rotation: 0 }] }
    const db = await new Promise<IDBDatabase>((resolve, reject) => { const request = indexedDB.open('collabcanvas-preview-v1'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error) })
    await new Promise<void>((resolve, reject) => { const transaction = db.transaction('documents', 'readwrite'); transaction.objectStore('documents').put(document, `${userId}:${id}`); transaction.oncomplete = () => resolve(); transaction.onerror = () => reject(transaction.error) })
    db.close()
    localStorage.setItem(`collabcanvas-canvas-v1:${userId}:${id}`, JSON.stringify(document))
  }, boardId)
  await page.goto(boardUrl)
  await expect(page.getByRole('alert')).toContainText('local image could not be loaded')
  await expect(page.getByLabel('Objects', { exact: true })).toContainText('image 1')
})

test('owner demo sharing, role changes and notifications', async ({ page }) => {
  await enterBoard(page)
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.getByRole('button', { name: 'Share and participants' }).click()
  const dialog = page.getByRole('dialog', { name: 'Demo sharing and participants' })
  await expect(dialog).toContainText('does not connect people or grant board access')
  await expect(dialog).toContainText('Studio (you)')
  await dialog.getByLabel('Invite to preview').fill('Alex Test')
  await dialog.getByRole('button', { name: 'Add demo participant' }).click()
  await expect(dialog).toContainText('Alex Test')
  await dialog.getByLabel('Role for Alex Test').selectOption('viewer')
  await expect(dialog).toContainText('Demo link · does not grant access')
  await dialog.getByRole('button', { name: 'Copy demo link' }).click()
  await expect(dialog.getByRole('status')).toContainText('does not grant access')
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('?demo=1')
  await dialog.getByRole('button', { name: 'Remove Alex Test' }).click()
  await expect(dialog.getByText('Alex Test')).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Close dialog' }).click()
  await page.getByRole('button', { name: /Demo notifications/ }).click()
  const notices = page.getByRole('dialog', { name: 'Demo notifications' })
  await expect(notices).toContainText('joined the demo board')
  await notices.getByRole('button', { name: 'Mark all as read' }).click()
  await expect(page.getByRole('button', { name: 'Demo notifications', exact: true })).toBeVisible()
})

for (const title of ['Launch planning', 'Brand exploration']) {
  test(`${title} cannot manage demo participants`, async ({ page }) => {
    await enterBoard(page, title)
    await page.getByRole('button', { name: 'Share and participants' }).click()
    const dialog = page.getByRole('dialog', { name: 'Demo sharing and participants' })
    await expect(dialog.getByRole('button', { name: 'Add demo participant' })).toHaveCount(0)
    await expect(dialog.getByRole('button', { name: /Remove/ })).toHaveCount(0)
    await expect(dialog.getByLabel(/Role for/)).toHaveCount(0)
    if (title === 'Brand exploration') {
      const before = await documentForBoard(page)
      await dialog.getByRole('button', { name: 'Simulate collaborator activity' }).click()
      expect(await documentForBoard(page)).toEqual(before)
    }
  })
}

test('remote edit stays outside local history and invalidates same-target command', async ({ page }) => {
  await enterBoard(page)
  const box = await page.getByRole('img', { name: /Whiteboard canvas/ }).boundingBox()
  await page.getByRole('button', { name: 'Rectangle' }).click()
  await page.mouse.move(box!.x + 150, box!.y + 140)
  await page.mouse.down(); await page.mouse.move(box!.x + 250, box!.y + 210); await page.mouse.up()
  await expect.poll(async () => (await documentForBoard(page)).elements.length).toBe(1)
  await page.getByRole('button', { name: 'Share and participants' }).click()
  await page.getByRole('button', { name: 'Simulate collaborator activity' }).click()
  await expect.poll(async () => (await documentForBoard(page)).elements[0]?.x).toBeGreaterThan(70)
  const afterRemote = (await documentForBoard(page)).elements[0].x
  await page.getByRole('button', { name: 'Close dialog' }).click()
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled()
  expect(afterRemote).toBeGreaterThan(0)
  await page.reload()
  expect((await documentForBoard(page)).elements[0].x).toBe(afterRemote)
})

test('cursor positions follow viewport transforms without changing canvas content', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await enterBoard(page)
  const cursor = page.locator('.mock-cursor').first()
  await expect(cursor).toBeVisible()
  const position = async () => cursor.evaluate(element => {
    const styles = getComputedStyle(element)
    const matrix = new DOMMatrixReadOnly(styles.transform)
    const source = element as HTMLElement
    return { renderedX: matrix.m41, renderedY: matrix.m42,
      expectedX: Number(source.dataset.worldX) * Number(source.dataset.zoom) + Number(source.dataset.viewX),
      expectedY: Number(source.dataset.worldY) * Number(source.dataset.zoom) + Number(source.dataset.viewY) }
  })
  const before = await position()
  expect(before.renderedX).toBeCloseTo(before.expectedX, 0)
  expect(before.renderedY).toBeCloseTo(before.expectedY, 0)
  await page.getByRole('button', { name: 'Zoom in' }).click()
  await expect.poll(async () => (await position()).renderedX - (await position()).expectedX).toBeCloseTo(0, 0)
  const after = await position()
  expect(after.renderedX).not.toBe(before.renderedX)
  await page.locator('.canvas-holder').evaluate(holder => holder.dispatchEvent(new WheelEvent('wheel', { deltaX: 60, deltaY: 0, bubbles: true, cancelable: true })))
  await expect.poll(async () => {
    const current = await position()
    return Math.abs(current.renderedX - current.expectedX)
  }).toBeLessThan(1)
  expect((await position()).renderedX).toBeLessThan(after.renderedX)
  expect((await documentForBoard(page)).elements).toHaveLength(0)
})

test('switching mock users keeps documents and history isolated', async ({ page }) => {
  await enterBoard(page)
  const box = await page.getByRole('img', { name: /Whiteboard canvas/ }).boundingBox()
  await page.getByRole('button', { name: 'Sticky note' }).click()
  await page.mouse.click(box!.x + 120, box!.y + 120)
  await page.getByRole('button', { name: 'Save text' }).click()
  await expect.poll(async () => (await documentForBoard(page)).elements.length).toBe(1)
  await page.getByRole('link', { name: 'Back to workspace' }).click()
  await page.getByRole('button', { name: 'Log out' }).click()
  await page.goto('/register')
  const register = page.getByRole('dialog')
  await register.getByLabel('Name', { exact: true }).fill('Other')
  await register.getByLabel('Email', { exact: true }).fill('other@example.com')
  await register.getByLabel('Password', { exact: true }).fill('Canvas123')
  await register.getByLabel('Confirm password', { exact: true }).fill('Canvas123')
  await register.getByRole('button', { name: 'Create account' }).click()
  await page.getByRole('button', { name: 'Open Product vision' }).first().click()
  await expect(page.getByLabel('Objects', { exact: true })).toContainText('No objects yet')
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled()
  await page.getByRole('link', { name: 'Back to workspace' }).click()
  await page.getByRole('button', { name: 'Log out' }).click()
  await page.goto('/login')
  const login = page.getByRole('dialog')
  await login.getByLabel('Email', { exact: true }).fill('studio@example.com')
  await login.getByLabel('Password', { exact: true }).fill('Canvas123')
  await login.getByRole('button', { name: 'Log in', exact: true }).click()
  await page.getByRole('button', { name: 'Open Product vision' }).first().click()
  await expect(page.getByLabel('Objects', { exact: true })).toContainText('sticky 1')
})

for (const theme of ['light', 'dark']) {
  test(`Phase 5 dialogs fit tested widths in ${theme} theme`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await enterBoard(page)
    if (theme === 'dark') {
      await page.getByRole('link', { name: 'Back to workspace' }).click()
      await page.getByRole('button', { name: 'Switch to dark theme' }).click()
      await page.getByRole('button', { name: 'Open Product vision' }).first().click()
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    }
    for (const width of [375, 390, 768, 1024, 1280, 1440]) {
      await page.setViewportSize({ width, height: 800 })
      await page.getByRole('button', { name: 'Share and participants' }).click()
      const dialog = page.getByRole('dialog', { name: 'Demo sharing and participants' })
      await expect(dialog).toBeVisible()
      const box = await dialog.boundingBox()
      expect(box!.x).toBeGreaterThanOrEqual(0)
      expect(box!.x + box!.width).toBeLessThanOrEqual(width)
      await page.keyboard.press('Escape')
      await expect(dialog).toHaveCount(0)
      if (width <= 900) {
        await page.getByRole('button', { name: 'Show properties' }).click()
        await expect(page.getByLabel('Objects', { exact: true })).toBeVisible()
        await page.getByRole('button', { name: 'Hide properties' }).click()
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    }
  })
}

test('landing and dashboard fit all requested widths in both themes', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  for (const theme of ['light', 'dark']) {
    if (theme === 'dark') await page.getByRole('button', { name: 'Switch to dark theme' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
    for (const width of [375, 390, 768, 1024, 1280, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      await expect(page.getByRole('heading', { name: 'Ideas in motion.' })).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    }
  }
  await page.goto('/register')
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Name', { exact: true }).fill('Studio')
  await dialog.getByLabel('Email', { exact: true }).fill('studio@example.com')
  await dialog.getByLabel('Password', { exact: true }).fill('Canvas123')
  await dialog.getByLabel('Confirm password', { exact: true }).fill('Canvas123')
  await dialog.getByRole('button', { name: 'Create account' }).click()
  for (const theme of ['dark', 'light']) {
    if (theme === 'light') await page.getByRole('button', { name: 'Switch to light theme' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
    for (const width of [375, 390, 768, 1024, 1280, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      await expect(page.getByRole('heading', { name: 'Welcome, Studio.' })).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    }
  }
})
