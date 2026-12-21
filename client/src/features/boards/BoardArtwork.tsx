import { useEffect, useId, useRef, useState } from 'react'
import { api, legacyFixtures } from '../../services/api'
import type { Element } from '../../canvas/model'
import type { Board } from './types'

type PreviewElement = Omit<Element, 'id'> & { id: string }
const previews = new Map<string, Promise<PreviewElement[]>>()

function WritingAnimation() {
  const maskId = 'erase-' + useId().replace(/[^a-zA-Z0-9_-]/g, '')
  return <svg className="writing-animation" viewBox="0 0 200 110" preserveAspectRatio="none" aria-hidden="true">
    <defs><mask id={maskId}><rect width="200" height="72" fill="white"/>
      <rect className="erase-mask" x="0" y="0" width="200" height="72" fill="black"/>
    </mask><pattern id={maskId + '-dots'} width="12" height="12" patternUnits="userSpaceOnUse">
      <circle cx="3" cy="3" r="1" fill="#707981" opacity=".35"/>
    </pattern></defs>
    <rect width="200" height="110" fill="#E7FFF2"/>
    <rect width="200" height="110" fill={`url(#${maskId}-dots)`}/>
    <g transform="translate(0 20)">
    <g mask={`url(#${maskId})`} fill="none" stroke="#2D493B" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
      <path className="handwriting ink-one" pathLength="1" d="M14 38 Q22 12 28 35 T43 32 Q49 20 53 32 T65 34 Q72 21 77 32 T90 31"/>
      <path className="handwriting ink-two" pathLength="1" d="M98 33 Q106 18 111 31 T124 33 Q131 20 137 31 T151 31 Q160 20 168 31"/>
      <path className="handwriting ink-three" pathLength="1" d="M17 49 Q88 44 171 47"/>
    </g>
    <g className="writing-pen"><path d="M0 0 5 -16 12 -12 3 2Z" fill="#25C77A" stroke="#111418" strokeWidth="1.5"/><path d="M0 0 3 2 0 5Z" fill="#111418"/></g>
    <g className="writing-eraser"><path d="m-5 0 12-14 12 10-12 14Z" fill="#FF7F60" stroke="#111418" strokeWidth="1.5" strokeLinejoin="round"/><path d="m-5 0 7-8 12 10-7 8Z" fill="#fff" stroke="#111418" strokeWidth="1.5"/></g>
    </g>
  </svg>
}

function CanvasPreview({ elements, background }: { elements: PreviewElement[]; background: Board['background'] }) {
  const visible = elements.slice(0, 500)
  const boxes = visible.map(e => {
    const xs = e.points?.map(p => p.x) ?? [e.x, e.x + e.w]
    const ys = e.points?.map(p => p.y) ?? [e.y, e.y + e.h]
    const x = Math.min(...xs), y = Math.min(...ys)
    return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
  })
  const left = Math.min(...boxes.map(b => b.x)), top = Math.min(...boxes.map(b => b.y))
  const right = Math.max(...boxes.map(b => b.x + b.w)), bottom = Math.max(...boxes.map(b => b.y + b.h))
  const width = Math.max(80, right - left), height = Math.max(40, bottom - top)
  const pad = Math.max(width, height) * .12
  const bg = background === 'carbon' ? '#111418' : background === 'paper' ? '#E7FFF2' : '#B7F3D0'
  return <svg viewBox={`${left - pad} ${top - pad} ${width + pad * 2} ${height + pad * 2}`} className="board-artwork canvas-preview" style={{ backgroundColor: bg }} aria-hidden="true">
    {visible.map((e, i) => {
      const b = boxes[i], cx = b.x + b.w / 2, cy = b.y + b.h / 2
      const stroke = e.stroke || '#111418', fill = e.fill === 'transparent' ? 'none' : e.fill
      return <g key={e.id} opacity={e.opacity ?? 1} transform={`rotate(${(e.rotation || 0) * 180 / Math.PI} ${cx} ${cy})`}>
        {e.type === 'stroke' ? <polyline points={(e.points ?? []).map(p => p.x + ',' + p.y).join(' ')} fill="none" stroke={stroke} strokeWidth={e.width || 2} strokeLinecap="round" strokeLinejoin="round"/>
          : e.type === 'text' ? <text x={b.x} y={b.y + e.fontSize} fontSize={e.fontSize} fill={stroke}>{e.text?.slice(0, 120)}</text>
          : e.shape === 'line' || e.shape === 'arrow' ? <line x1={e.x} y1={e.y} x2={e.x + e.w} y2={e.y + e.h} stroke={stroke} strokeWidth={e.width || 2}/>
          : e.shape === 'circle' || e.shape === 'ellipse' ? <ellipse cx={cx} cy={cy} rx={b.w / 2} ry={b.h / 2} fill={fill} stroke={stroke} strokeWidth={e.width || 2}/>
          : <><rect x={b.x} y={b.y} width={b.w} height={b.h} rx={e.type === 'sticky' ? 4 : 1} fill={e.type === 'image' ? bg : fill} stroke={stroke} strokeWidth={e.width || 2}/>
            {e.type === 'sticky' && <text x={b.x + 8} y={b.y + (e.fontSize || 16) + 5} fontSize={e.fontSize || 16} fill={stroke}>{e.text?.slice(0, 24)}</text>}
          </>}
      </g>
    })}
  </svg>
}

export function BoardArtwork({ board }: { board: Board }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [elements, setElements] = useState<PreviewElement[]>([])
  useEffect(() => {
    const node = ref.current
    if (!node || legacyFixtures) return
    let active = true
    const load = () => {
      const key = board.id + ':' + (board.revision ?? board.updatedAt)
      let request = previews.get(key)
      if (!request) {
        request = api<{ elements: PreviewElement[] }>('/api/v1/boards/' + encodeURIComponent(board.id) + '/elements', {}, false)
          .then(r => r.elements).catch(() => { previews.delete(key); return [] })
        previews.set(key, request)
        if (previews.size > 200) previews.delete(previews.keys().next().value!)
      }
      void request.then(items => { if (active) setElements(items) })
    }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { load(); observer.disconnect() }
    }, { rootMargin: '150px' })
    observer.observe(node)
    return () => { active = false; observer.disconnect() }
  }, [board.id, board.revision, board.updatedAt])
  return <span ref={ref} className={`board-cover cover-${board.background}`}>
    <svg className="cover-pattern" viewBox="0 0 600 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="1">
        {[0, 1, 2, 3, 4, 5, 6, 7, 8].map(n => <ellipse key={n} cx="510" cy="150" rx={105 + n * 23} ry={65 + n * 16} transform="rotate(-28 510 150)"/>)}
        <path d="M0 245C140 178 210 290 365 216S535 202 600 170" strokeWidth="2"/>
      </g>
      <g fill="currentColor"><circle cx="74" cy="220" r="4"/><circle cx="294" cy="239" r="5"/><circle cx="559" cy="45" r="4"/></g>
    </svg>
    <span className="cover-copy"><span className="cover-kicker"><span/> WORKSPACE BOARD</span>
      <strong>{board.title}</strong><span className="cover-detail">{elements.length ? `${elements.length} canvas objects` : 'Creative workspace'}</span>
    </span>
    <span className="cover-stack" aria-hidden="true">
      <span className="cover-sheet sheet-back"/><span className="cover-sheet sheet-middle"/>
      <span className="cover-sheet sheet-front">{elements.length > 0 && <CanvasPreview elements={elements} background={board.background}/>}<WritingAnimation/></span>
      <span className="cover-cursor"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 3 19 14l-7 1-3 6Z" fill="#FF7F60" stroke="#111418" strokeWidth="1.5" strokeLinejoin="round"/></svg></span>
    </span>
  </span>
}

export function DefaultArtwork({ board }: { board: Pick<Board, 'background' | 'artwork'> }) {
  const bg = board.background === 'carbon' ? '#111418' : board.background === 'paper' ? '#E7FFF2' : '#B7F3D0'
  const ink = board.background === 'carbon' ? '#E7FFF2' : '#111418'
  return <svg viewBox="0 0 320 160" className="board-artwork" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
    <rect width="320" height="160" fill={bg}/>
    <g fill={ink} opacity=".14">{Array.from({ length: 16 }, (_, x) => Array.from({ length: 8 }, (_, y) =>
      <circle key={x + ':' + y} cx={x * 22 + 6} cy={y * 22 + 7} r="1"/>))}</g>
    {board.artwork === 'flow' && <>
      <path d="M92 79h45m52 0h39" stroke={ink} strokeWidth="2" strokeDasharray="4 3"/>
      <g transform="rotate(-7 66 79)"><rect x="30" y="54" width="65" height="51" rx="5" fill="#E7FFF2" stroke="#707981"/><path d="M41 68h39m-39 9h29m-29 9h34" stroke="#707981" strokeWidth="3" strokeLinecap="round"/></g>
      <circle cx="163" cy="79" r="27" fill="#25C77A" stroke="#111418" strokeWidth="2"/>
      <path d="m151 79 8 8 15-17" fill="none" stroke="#111418" strokeWidth="3" strokeLinecap="round"/>
      <rect x="226" y="58" width="58" height="42" rx="5" fill="#25C77A" stroke="#111418"/>
    </>}
    {board.artwork === 'notes' && <>
      {[0, 1, 2].map((n) => <g key={n} transform={`translate(${48 + n * 76} ${48 + (n % 2) * 12}) rotate(${n === 0 ? -8 : 5} 30 30)`}>
        <rect width="61" height="62" rx="4" fill={['#25C77A', '#B7F3D0', '#E7FFF2'][n]} stroke="#707981"/>
        <path d="M10 16h40m-40 9h30m-30 9h35" stroke="#111418" opacity=".5" strokeWidth="3" strokeLinecap="round"/>
      </g>)}
    </>}
    {board.artwork === 'orbit' && <>
      <ellipse cx="160" cy="80" rx="87" ry="36" fill="none" stroke="#707981" strokeWidth="2" transform="rotate(-15 160 80)"/>
      <circle cx="160" cy="80" r="29" fill="#25C77A"/><circle cx="87" cy="98" r="12" fill="#B7F3D0"/>
      <rect x="222" y="40" width="23" height="23" rx="5" fill="#E7FFF2" transform="rotate(15 233 51)"/>
    </>}
  </svg>
}
