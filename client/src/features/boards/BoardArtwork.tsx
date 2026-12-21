import type { Board } from './types'

export function BoardArtwork({ board }: { board: Pick<Board, 'background' | 'artwork'> }) {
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
