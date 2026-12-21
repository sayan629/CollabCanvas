export type Tool = 'select' | 'hand' | 'pen' | 'highlighter' | 'eraser' | 'rectangle' | 'circle' | 'ellipse' | 'triangle' | 'line' | 'arrow' | 'diamond' | 'polygon' | 'text' | 'sticky'
export type Shape = Exclude<Tool, 'select' | 'hand' | 'pen' | 'highlighter' | 'eraser' | 'text' | 'sticky'>
export type Element = {
  id: string; type: 'stroke' | 'shape' | 'text' | 'sticky' | 'image'; shape?: Shape
  x: number; y: number; w: number; h: number; points?: { x: number; y: number }[]
  text?: string; stroke: string; fill: string; width: number; fontSize: number; opacity: number; rotation: number
  assetId?: string; alt?: string; intrinsicWidth?: number; intrinsicHeight?: number
}
export type Document = { version: 1; elements: Element[] }
export type Viewport = { x: number; y: number; zoom: number }
export const emptyDocument = (): Document => ({ version: 1, elements: [] })
export const newElement = (type: Element['type'], x: number, y: number, style: Partial<Element> = {}): Element => ({
  id: crypto.randomUUID(), type, x, y, w: 1, h: 1, stroke: '#111418', fill: '#B7F3D0',
  width: 3, fontSize: 24, opacity: 1, rotation: 0, ...style,
})
export function screenToWorld(point: { x: number; y: number }, view: Viewport) {
  return { x: (point.x - view.x) / view.zoom, y: (point.y - view.y) / view.zoom }
}
export function worldToScreen(point: { x: number; y: number }, view: Viewport) {
  return { x: point.x * view.zoom + view.x, y: point.y * view.zoom + view.y }
}
export function rotationHandle(e: Element, view: Viewport) {
  const b = bounds(e), center = worldToScreen({ x: b.x + b.w / 2, y: b.y + b.h / 2 }, view)
  const distance = b.h * view.zoom / 2 + 28
  return { x: center.x + Math.sin(e.rotation) * distance, y: center.y - Math.cos(e.rotation) * distance }
}
export function elementLabel(e: Element, index: number) {
  const kind = e.type === 'shape' ? e.shape ?? 'shape' : e.type
  const text = e.text?.trim().slice(0, 40)
  return `${kind} ${index + 1}${text ? `: ${text}` : ''}`
}
export function bounds(e: Element) {
  const xs = e.points?.map(p => p.x), ys = e.points?.map(p => p.y)
  return { x: xs?.length ? Math.min(...xs) : Math.min(e.x, e.x + e.w),
    y: ys?.length ? Math.min(...ys) : Math.min(e.y, e.y + e.h),
    w: xs?.length ? Math.max(...xs) - Math.min(...xs) : Math.abs(e.w),
    h: ys?.length ? Math.max(...ys) - Math.min(...ys) : Math.abs(e.h) }
}
export function hitTest(e: Element, p: { x: number; y: number }, tolerance = 9): boolean {
  const b = bounds(e), t = tolerance + e.width / 2
  if (p.x < b.x - t || p.x > b.x + b.w + t || p.y < b.y - t || p.y > b.y + b.h + t) return false
  const distance = (a: { x: number; y: number }, z: { x: number; y: number }) => {
    const dx = z.x - a.x, dy = z.y - a.y, length = dx * dx + dy * dy
    const fraction = length ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length)) : 0
    return Math.hypot(p.x - a.x - fraction * dx, p.y - a.y - fraction * dy)
  }
  if (e.type === 'stroke' && e.points?.length) return e.points.length === 1
    ? Math.hypot(p.x - e.points[0].x, p.y - e.points[0].y) <= t
    : e.points.slice(1).some((point, index) => distance(e.points![index], point) <= t)
  if (e.type === 'shape' && (e.shape === 'line' || e.shape === 'arrow')) return distance({ x: e.x, y: e.y }, { x: e.x + e.w, y: e.y + e.h }) <= t
  if (e.type === 'shape' && (e.shape === 'circle' || e.shape === 'ellipse')) {
    const rx = Math.max(1, b.w / 2 + t), ry = Math.max(1, b.h / 2 + t)
    return ((p.x - b.x - b.w / 2) / rx) ** 2 + ((p.y - b.y - b.h / 2) / ry) ** 2 <= 1
  }
  return true
}
export function moved(e: Element, dx: number, dy: number): Element {
  return { ...e, x: e.x + dx, y: e.y + dy, points: e.points?.map(p => ({ x: p.x + dx, y: p.y + dy })) }
}
export function validDocument(value: unknown): value is Document {
  if (!value || typeof value !== 'object') return false
  const doc = value as Document
  return doc.version === 1 && Array.isArray(doc.elements) && doc.elements.length <= 10000 && doc.elements.every(e =>
    !!e && typeof e.id === 'string' && ['stroke', 'shape', 'text', 'sticky', 'image'].includes(e.type)
    && [e.x, e.y, e.w, e.h, e.width, e.fontSize, e.opacity, e.rotation].every(n => typeof n === 'number' && Number.isFinite(n))
    && (e.type !== 'image' || typeof e.assetId === 'string' && !!e.assetId && typeof e.alt === 'string'
      && typeof e.intrinsicWidth === 'number' && e.intrinsicWidth > 0 && typeof e.intrinsicHeight === 'number' && e.intrinsicHeight > 0)
    && typeof e.stroke === 'string' && typeof e.fill === 'string' && (!e.points || Array.isArray(e.points) && e.points.length <= 20000
      && e.points.every(p => Number.isFinite(p.x) && Number.isFinite(p.y)))
    && (!e.text || typeof e.text === 'string'))
}
