import { bounds, rotationHandle, worldToScreen, type Element, type Viewport } from './model'
import type { ImageAssetCache } from './imageAssets'

export function render(ctx: CanvasRenderingContext2D, elements: Element[], view: Viewport, selected: string[], editable = true, images?: ImageAssetCache) {
  const { clientWidth: width, clientHeight: height } = ctx.canvas
  ctx.clearRect(0, 0, width, height)
  ctx.save()
  ctx.translate(view.x, view.y); ctx.scale(view.zoom, view.zoom)
  const left = -view.x / view.zoom, top = -view.y / view.zoom
  const right = (width - view.x) / view.zoom, bottom = (height - view.y) / view.zoom
  const step = 24, r = Math.max(1, 1.1 / view.zoom)
  ctx.fillStyle = '#98bba9'
  for (let x = Math.floor(left / step) * step; x < right; x += step)
    for (let y = Math.floor(top / step) * step; y < bottom; y += step) {
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill()
    }
  for (const e of elements) drawElement(ctx, e, images)
  ctx.restore()
  for (const e of elements.filter(e => selected.includes(e.id))) {
    const b = bounds(e), p = worldToScreen(b, view)
    const w = b.w * view.zoom, h = b.h * view.zoom
    ctx.strokeStyle = '#25C77A'; ctx.lineWidth = 2; ctx.setLineDash([6, 4])
    ctx.strokeRect(p.x - 5, p.y - 5, w + 10, h + 10); ctx.setLineDash([])
    for (const [x, y] of [[p.x - 5, p.y - 5], [p.x + w + 5, p.y - 5], [p.x - 5, p.y + h + 5], [p.x + w + 5, p.y + h + 5]]) {
      ctx.fillStyle = '#E7FFF2'; ctx.fillRect(x - 4, y - 4, 8, 8); ctx.strokeRect(x - 4, y - 4, 8, 8)
    }
    if (editable && e.type === 'shape') {
      const handle = rotationHandle(e, view)
      const centerX = p.x + w / 2, centerY = p.y + h / 2
      const topX = centerX + Math.sin(e.rotation) * h / 2, topY = centerY - Math.cos(e.rotation) * h / 2
      ctx.beginPath(); ctx.moveTo(topX, topY); ctx.lineTo(handle.x, handle.y)
      ctx.strokeStyle = '#116a45'; ctx.lineWidth = 2; ctx.stroke()
      ctx.beginPath(); ctx.arc(handle.x, handle.y, 7, 0, Math.PI * 2)
      ctx.fillStyle = '#E7FFF2'; ctx.fill(); ctx.stroke()
    }
  }
}
function drawElement(ctx: CanvasRenderingContext2D, e: Element, images?: ImageAssetCache) {
  ctx.save(); ctx.globalAlpha = e.opacity; ctx.strokeStyle = e.stroke; ctx.fillStyle = e.fill
  ctx.lineWidth = e.width; ctx.lineCap = 'round'; ctx.lineJoin = 'round'
  if (e.type === 'image') {
    const image = e.assetId ? images?.get(e.assetId) : undefined
    if (image) ctx.drawImage(image, e.x, e.y, e.w, e.h)
    else { ctx.fillStyle = '#e7fff2'; ctx.fillRect(e.x, e.y, e.w, e.h); ctx.strokeRect(e.x, e.y, e.w, e.h)
      ctx.fillStyle = '#111418'; ctx.font = '14px Segoe UI, sans-serif'; ctx.fillText(image === null ? 'Image unavailable' : 'Loading image…', e.x + 10, e.y + 24) }
  } else if (e.type === 'stroke' && e.points?.length) {
    ctx.beginPath(); ctx.moveTo(e.points[0].x, e.points[0].y)
    for (const p of e.points.slice(1)) ctx.lineTo(p.x, p.y)
    ctx.stroke()
  } else if (e.type === 'shape') {
    const b = bounds(e), cx = b.x + b.w / 2, cy = b.y + b.h / 2
    ctx.translate(cx, cy); ctx.rotate(e.rotation); ctx.translate(-cx, -cy)
    ctx.beginPath()
    if (e.shape === 'circle' || e.shape === 'ellipse') ctx.ellipse(cx, cy, Math.max(.5, b.w / 2), Math.max(.5, b.h / 2), 0, 0, Math.PI * 2)
    else if (e.shape === 'triangle') { ctx.moveTo(cx, b.y); ctx.lineTo(b.x + b.w, b.y + b.h); ctx.lineTo(b.x, b.y + b.h); ctx.closePath() }
    else if (e.shape === 'diamond') { ctx.moveTo(cx, b.y); ctx.lineTo(b.x + b.w, cy); ctx.lineTo(cx, b.y + b.h); ctx.lineTo(b.x, cy); ctx.closePath() }
    else if (e.shape === 'polygon') { for (let n = 0; n < 6; n++) { const x = cx + Math.cos(n * Math.PI / 3) * b.w / 2, y = cy + Math.sin(n * Math.PI / 3) * b.h / 2; if (!n) ctx.moveTo(x, y); else ctx.lineTo(x, y) } ctx.closePath() }
    else if (e.shape === 'line' || e.shape === 'arrow') {
      ctx.moveTo(e.x, e.y); ctx.lineTo(e.x + e.w, e.y + e.h)
      if (e.shape === 'arrow') {
        const angle = Math.atan2(e.h, e.w), x = e.x + e.w, y = e.y + e.h
        ctx.moveTo(x - Math.cos(angle - .5) * 13, y - Math.sin(angle - .5) * 13)
        ctx.lineTo(x, y); ctx.lineTo(x - Math.cos(angle + .5) * 13, y - Math.sin(angle + .5) * 13)
      }
    } else ctx.rect(b.x, b.y, b.w, b.h)
    if (e.fill !== 'transparent' && e.shape !== 'line' && e.shape !== 'arrow') ctx.fill()
    ctx.stroke()
  } else if (e.type === 'sticky') {
    ctx.fillRect(e.x, e.y, e.w, e.h)
    ctx.fillStyle = '#111418'; ctx.font = `${e.fontSize}px Segoe UI, sans-serif`
    wrapText(ctx, e.text ?? '', e.x + 12, e.y + 14 + e.fontSize, Math.max(20, e.w - 24), e.fontSize * 1.3)
  } else if (e.type === 'text') {
    ctx.fillStyle = e.stroke; ctx.font = `${e.fontSize}px Segoe UI, sans-serif`
    wrapText(ctx, e.text ?? '', e.x, e.y + e.fontSize, Math.max(20, e.w), e.fontSize * 1.3)
  }
  ctx.restore()
}
function wrapText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth: number, line: number) {
  for (const paragraph of text.split('\n')) {
    let current = ''
    for (const word of paragraph.split(' ')) {
      const next = current ? current + ' ' + word : word
      if (ctx.measureText(next).width > maxWidth && current) { ctx.fillText(current, x, y); y += line; current = word } else current = next
    }
    ctx.fillText(current, x, y); y += line
  }
}
