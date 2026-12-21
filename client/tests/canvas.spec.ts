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
}

async function elements(page: Page) {
  return page.evaluate(() => {
    const id = location.pathname.split('/').at(-1)
    const entry = Object.entries(localStorage).find(([key]) => key.startsWith('collabcanvas-canvas-v1:') && key.endsWith(`:${id}`))
    return entry ? JSON.parse(entry[1]).elements as { type: string; x: number; y: number; text?: string }[] : []
  })
}

async function drawRectangle(page: Page) {
  const box = await page.getByRole('img', { name: /Whiteboard canvas/ }).boundingBox()
  const x = box!.x + 160, y = box!.y + 150
  await page.getByRole('button', { name: 'Rectangle' }).click()
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 120, y + 80, { steps: 4 })
  await page.mouse.up()
  await expect.poll(async () => (await elements(page)).length).toBe(1)
  return { x, y }
}

test('eraser sweeps across objects and undo restores the whole sweep', async ({ page }) => {
  await enterBoard(page)
  const { x, y } = await drawRectangle(page)
  await page.getByRole('button', { name: 'Rectangle' }).click()
  await page.mouse.move(x + 170, y)
  await page.mouse.down()
  await page.mouse.move(x + 290, y + 80, { steps: 4 })
  await page.mouse.up()
  await expect.poll(async () => (await elements(page)).length).toBe(2)

  const eraser = page.getByRole('button', { name: 'Eraser' })
  await expect(eraser.locator('svg.lucide-eraser')).toHaveCount(1)
  await eraser.click()
  await expect(page.getByRole('img', { name: /Whiteboard canvas/ })).toHaveCSS('cursor', /eraser-cursor\.svg/)
  await page.mouse.move(x + 45, y + 35)
  await page.mouse.down()
  await page.mouse.move(x + 230, y + 35, { steps: 2 })
  await page.mouse.up()
  await expect.poll(async () => (await elements(page)).length).toBe(0)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect.poll(async () => (await elements(page)).length).toBe(2)
})

test('drag rotation, undo, redo and reload preserve the shape', async ({ page }) => {
  await enterBoard(page)
  const { x, y } = await drawRectangle(page)
  await page.getByRole('button', { name: 'Select', exact: true }).click()
  await page.mouse.click(x + 50, y + 35)
  await page.mouse.move(x + 60, y - 28)
  await page.mouse.down()
  await page.mouse.move(x + 155, y + 40, { steps: 8 })
  await page.mouse.up()
  await expect.poll(async () => page.evaluate(() => {
    const key = Object.keys(localStorage).find(value => value.startsWith('collabcanvas-canvas-v1:') && value.endsWith(location.pathname.split('/').at(-1)!))!
    return JSON.parse(localStorage.getItem(key)!).elements[0].rotation as number
  })).toBeGreaterThan(0.5)
  const rotated = await page.evaluate(() => {
    const key = Object.keys(localStorage).find(value => value.startsWith('collabcanvas-canvas-v1:') && value.endsWith(location.pathname.split('/').at(-1)!))!
    return JSON.parse(localStorage.getItem(key)!).elements[0].rotation as number
  })
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect.poll(async () => page.evaluate(() => {
    const key = Object.keys(localStorage).find(value => value.startsWith('collabcanvas-canvas-v1:') && value.endsWith(location.pathname.split('/').at(-1)!))!
    return JSON.parse(localStorage.getItem(key)!).elements[0].rotation as number
  })).toBe(0)
  await page.getByRole('button', { name: 'Redo' }).click()
  await expect.poll(async () => page.evaluate(() => {
    const key = Object.keys(localStorage).find(value => value.startsWith('collabcanvas-canvas-v1:') && value.endsWith(location.pathname.split('/').at(-1)!))!
    return JSON.parse(localStorage.getItem(key)!).elements[0].rotation as number
  })).toBeCloseTo(rotated, 2)
  await page.reload()
  await expect(page.getByLabel('Rotation')).toHaveCount(0)
  await page.getByLabel('Objects', { exact: true }).selectOption({ label: 'rectangle 1' })
  await expect(page.getByLabel('Rotation')).toHaveValue(String(Math.round(rotated * 100) / 100))
})

for (const title of ['Product vision', 'Launch planning']) {
  test(`${title} keyboard object selection, movement and deletion`, async ({ page }) => {
    await enterBoard(page, title)
    await drawRectangle(page)
    await page.getByLabel('Objects', { exact: true }).selectOption({ label: 'rectangle 1' })
    const focus = page.getByRole('button', { name: 'Focus rectangle 1 on canvas' })
    await focus.click()
    await expect(page.getByRole('img', { name: /Selected rectangle 1/ })).toBeFocused()
    await page.keyboard.press('Shift+ArrowRight')
    await expect.poll(async () => (await elements(page))[0]?.x).toBe(90)
    await page.keyboard.press('Control+z')
    await expect.poll(async () => (await elements(page))[0]?.x).toBe(80)
    await page.keyboard.press('Control+Shift+z')
    await expect.poll(async () => (await elements(page))[0]?.x).toBe(90)
    await page.reload()
    await page.getByLabel('Objects', { exact: true }).selectOption({ label: 'rectangle 1' })
    await page.getByRole('button', { name: 'Focus rectangle 1 on canvas' }).click()
    await page.keyboard.press('Delete')
    await expect.poll(async () => (await elements(page)).length).toBe(0)
  })
}

test('viewer can identify an object but cannot rotate, move or delete it', async ({ page }) => {
  await enterBoard(page, 'Brand exploration')
  await page.evaluate(async () => {
    const id = location.pathname.split('/').at(-1)!
    const user = JSON.parse(localStorage.getItem('collabcanvas-auth-users-v1') || '[]')
    const userId = user[0]?.id ?? Object.keys(localStorage).find(key => key.startsWith('collabcanvas-boards-v1:'))!.split(':')[1]
    const document = { version: 1, elements: [{ id: crypto.randomUUID(), type: 'shape', shape: 'rectangle', x: 20, y: 20, w: 80, h: 50, stroke: '#111418', fill: '#B7F3D0', width: 3, fontSize: 24, opacity: 1, rotation: 0 }] }
    const db = await new Promise<IDBDatabase>((resolve, reject) => { const request = indexedDB.open('collabcanvas-preview-v1'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error) })
    await new Promise<void>((resolve, reject) => { const transaction = db.transaction('documents', 'readwrite'); transaction.objectStore('documents').put(document, `${userId}:${id}`); transaction.oncomplete = () => resolve(); transaction.onerror = () => reject(transaction.error) })
    db.close()
    localStorage.setItem(`collabcanvas-canvas-v1:${userId}:${id}`, JSON.stringify(document))
  })
  await page.reload()
  await page.getByLabel('Objects', { exact: true }).selectOption({ label: 'rectangle 1' })
  await expect(page.getByLabel('Rotation')).toHaveCount(0)
  await page.getByRole('button', { name: 'Focus rectangle 1 on canvas' }).click()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Delete')
  expect(await elements(page)).toMatchObject([{ x: 20, y: 20 }])
})

test('draw, select, move, undo, redo and persist', async ({ page }) => {
  await enterBoard(page)
  const canvas = page.getByRole('img', { name: /Whiteboard canvas/ })
  const box = await canvas.boundingBox()
  expect(box).toBeTruthy()
  const x = box!.x + 160, y = box!.y + 150
  await page.getByRole('button', { name: 'Rectangle' }).click()
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 120, y + 80, { steps: 5 })
  await page.mouse.up()
  await expect.poll(async () => (await elements(page)).length).toBe(1)
  await page.getByRole('button', { name: 'Select', exact: true }).click()
  await page.mouse.move(x + 40, y + 40)
  await page.mouse.down()
  await page.mouse.move(x + 80, y + 70)
  await page.mouse.up()
  await expect.poll(async () => (await elements(page))[0]?.x).toBeGreaterThan(100)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect.poll(async () => (await elements(page))[0]?.x).toBeLessThan(100)
  await page.getByRole('button', { name: 'Redo' }).click()
  await expect.poll(async () => (await elements(page))[0]?.x).toBeGreaterThan(100)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Product vision' })).toBeVisible()
  expect((await elements(page)).length).toBe(1)
})

test('sticky note text, duplicate and delete', async ({ page }) => {
  await enterBoard(page)
  const box = await page.getByRole('img', { name: /Whiteboard canvas/ }).boundingBox()
  await page.getByRole('button', { name: 'Sticky note' }).click()
  await page.mouse.click(box!.x + 180, box!.y + 180)
  await page.getByRole('textbox', { name: 'Text content' }).fill('Planning ideas')
  await page.getByRole('button', { name: 'Save text' }).click()
  await expect.poll(async () => (await elements(page))[0]?.text).toBe('Planning ideas')
  await page.getByRole('button', { name: 'Duplicate' }).click()
  await expect.poll(async () => (await elements(page)).length).toBe(2)
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect.poll(async () => (await elements(page)).length).toBe(1)
})

test('viewer board cannot edit and missing board has recovery', async ({ page }) => {
  await enterBoard(page, 'Brand exploration')
  await expect(page.getByText('View only')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Pen', exact: true })).toBeDisabled()
  await page.goto('/boards/does-not-exist')
  await expect(page.getByRole('heading', { name: 'Board unavailable' })).toBeVisible()
})

test('canvas documents stay separate and invalid saved data is preserved', async ({ page }) => {
  await enterBoard(page)
  const firstBoard = page.url()
  const firstBox = await page.getByRole('img', { name: /Whiteboard canvas/ }).boundingBox()
  await page.getByRole('button', { name: 'Text', exact: true }).click()
  await page.mouse.click(firstBox!.x + 140, firstBox!.y + 140)
  await page.getByRole('textbox', { name: 'Text content' }).fill('Only on first board')
  await page.getByRole('button', { name: 'Save text' }).click()
  await expect.poll(async () => (await elements(page)).length).toBe(1)
  await page.getByRole('link', { name: 'Back to workspace' }).click()
  await page.getByRole('button', { name: 'Open Research notes' }).first().click()
  await expect.poll(async () => page.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith('collabcanvas-canvas-v1:')))).toHaveLength(2)
  const current = await page.evaluate(() => {
    const key = Object.keys(localStorage).find(value => value.startsWith('collabcanvas-canvas-v1:') && value.endsWith(location.pathname.split('/').at(-1)!))!
    return JSON.parse(localStorage.getItem(key)!).elements
  })
  expect(current).toHaveLength(0)
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find(value => value.startsWith('collabcanvas-canvas-v1:') && value.endsWith(location.pathname.split('/').at(-1)!))!
    localStorage.setItem(key, '{broken')
  })
  await page.reload()
  await expect(page.getByRole('status')).toContainText('preserved')
  await expect(page.getByRole('button', { name: 'Pen', exact: true })).toBeVisible()
  await page.goto(firstBoard)
  expect((await elements(page)).length).toBe(1)
})

test('zoom controls and keyboard history work', async ({ page }) => {
  await enterBoard(page)
  await page.getByRole('button', { name: 'Zoom in' }).click()
  await expect(page.getByText('120%', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Zoom out' }).click()
  await expect(page.getByText('100%', { exact: true })).toBeVisible()
  const box = await page.getByRole('img', { name: /Whiteboard canvas/ }).boundingBox()
  await page.getByRole('button', { name: 'Sticky note' }).click()
  await page.mouse.click(box!.x + 120, box!.y + 130)
  await page.getByRole('button', { name: 'Save text' }).click()
  await page.keyboard.press('Control+z')
  await expect.poll(async () => (await elements(page)).length).toBe(0)
  await page.keyboard.press('Control+Shift+z')
  await expect.poll(async () => (await elements(page)).length).toBe(1)
})

for (const width of [375, 768, 1024, 1440]) {
  test(`workspace fits ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await enterBoard(page)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await expect(page.getByRole('button', { name: 'Zoom in' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Fit content' })).toBeVisible()
  })
}

