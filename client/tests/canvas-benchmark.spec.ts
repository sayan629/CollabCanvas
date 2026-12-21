import { test, expect } from '@playwright/test'

test('measure 1,000-object canvas rendering and pan interaction', async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const { render } = await import('../src/canvas/render')
    const objects = Array.from({ length: 1000 }, (_, index) => ({
      id: String(index), type: 'shape' as const, shape: 'rectangle' as const,
      x: (index % 40) * 36, y: Math.floor(index / 40) * 36, w: 26, h: 20,
      stroke: '#111418', fill: '#B7F3D0', width: 2, fontSize: 24, opacity: 1, rotation: 0,
    }))
    const canvas = document.createElement('canvas')
    canvas.width = 1012; canvas.height = 656
    canvas.style.width = '1012px'; canvas.style.height = '656px'
    document.body.append(canvas)
    const context = canvas.getContext('2d')!
    const view = { x: 0, y: 0, zoom: 1 }
    const samples: number[] = []
    for (let index = 0; index < 120; index++) {
      view.x = -index * 2
      const start = performance.now()
      render(context, objects, view, [])
      samples.push(performance.now() - start)
    }
    const sorted = samples.slice(20).sort((a, b) => a - b)
    const frameSamples: number[] = []
    let previous = performance.now()
    for (let index = 0; index < 60; index++) {
      await new Promise<void>(resolve => requestAnimationFrame(() => {
        view.x -= 2
        render(context, objects, view, [])
        const now = performance.now()
        frameSamples.push(now - previous)
        previous = now
        resolve()
      }))
    }
    canvas.remove()
    const frames = frameSamples.slice(5).sort((a, b) => a - b)
    const percentile = (values: number[], p: number) => values[Math.min(values.length - 1, Math.floor(values.length * p))]
    return { objectCount: objects.length, renderMedianMs: percentile(sorted, .5), renderP95Ms: percentile(sorted, .95),
      frameMedianMs: percentile(frames, .5), frameP95Ms: percentile(frames, .95), maxRenderMs: sorted.at(-1),
      userAgent: navigator.userAgent, devicePixelRatio: devicePixelRatio, canvas: '1012x656 CSS pixels' }
  })
  console.log('CANVAS_BENCHMARK ' + JSON.stringify(result))
})

test('measure application pan with 1,000 persisted objects', async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto('/register')
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Name', { exact: true }).fill('Benchmark')
  await dialog.getByLabel('Email', { exact: true }).fill('benchmark@example.com')
  await dialog.getByLabel('Password', { exact: true }).fill('Canvas123')
  await dialog.getByLabel('Confirm password', { exact: true }).fill('Canvas123')
  await dialog.getByRole('button', { name: 'Create account' }).click()
  await page.getByRole('button', { name: 'Open Product vision' }).first().click()
  await page.evaluate(() => {
    const boardId = location.pathname.split('/').at(-1)!
    const userId = Object.keys(localStorage).find(key => key.startsWith('collabcanvas-boards-v1:'))!.split(':')[1]
    const elements = Array.from({ length: 1000 }, (_, index) => ({
      id: String(index), type: 'shape', shape: 'rectangle', x: (index % 40) * 36,
      y: Math.floor(index / 40) * 36, w: 26, h: 20, stroke: '#111418',
      fill: '#B7F3D0', width: 2, fontSize: 24, opacity: 1, rotation: 0,
    }))
    localStorage.setItem(`collabcanvas-canvas-v1:${userId}:${boardId}`, JSON.stringify({ version: 1, elements }))
  })
  await page.reload()
  await expect(page.locator('#canvas-object-picker option')).toHaveCount(1001)
  const result = await page.evaluate(async () => {
    const holder = document.querySelector('.canvas-holder')!
    const samples: number[] = []
    for (let index = 0; index < 50; index++) {
      const start = performance.now()
      holder.dispatchEvent(new WheelEvent('wheel', { deltaX: 2, deltaY: 0, bubbles: true, cancelable: true }))
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
      samples.push(performance.now() - start)
    }
    const sorted = samples.slice(5).sort((a, b) => a - b)
    return { objectCount: 1000, panMedianMs: sorted[Math.floor(sorted.length * .5)],
      panP95Ms: sorted[Math.floor(sorted.length * .95)],
      panMaxMs: sorted.at(-1), devicePixelRatio, viewport: `${innerWidth}x${innerHeight}` }
  })
  console.log('CANVAS_APP_BENCHMARK ' + JSON.stringify(result))
})
