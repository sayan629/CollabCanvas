import { useId } from 'react'

export function WelcomeCanvas() {
  const dots = 'welcome-dots-' + useId().replace(/[^a-zA-Z0-9_-]/g, '')
  return <svg className="welcome-canvas-scene" viewBox="0 0 380 210" aria-hidden="true">
    <defs><pattern id={dots} width="15" height="15" patternUnits="userSpaceOnUse">
      <circle cx="3" cy="3" r="1" fill="#B7F3D0" opacity=".28"/>
    </pattern></defs>
    <g transform="rotate(-5 190 105)">
      <rect x="19" y="23" width="342" height="164" rx="15" fill="#111418" stroke="#707981"/>
      <rect x="20" y="24" width="340" height="162" rx="14" fill={`url(#${dots})`}/>
      <g className="welcome-note note-one" transform="translate(54 52) rotate(-7 34 29)">
        <rect x="2" y="4" width="66" height="54" rx="5" fill="#000" opacity=".25"/>
        <rect width="66" height="54" rx="5" fill="#B7F3D0"/>
        <path d="M11 15h39M11 23h32M11 31h36" stroke="#2D493B" strokeWidth="3" strokeLinecap="round"/>
      </g>
      <g className="welcome-note note-two" transform="translate(256 98) rotate(8 30 24)">
        <rect x="2" y="4" width="63" height="50" rx="5" fill="#000" opacity=".25"/>
        <rect width="63" height="50" rx="5" fill="#FF7F60"/>
        <path d="M11 15h37M11 23h28M11 31h33" stroke="#552b24" strokeWidth="3" strokeLinecap="round"/>
      </g>
      <path d="M119 76Q185 40 224 95T261 116" fill="none" stroke="#B7F3D0" strokeWidth="2" strokeDasharray="3 5" className="welcome-link"/>
      <path className="welcome-draw" d="M127 112q12 21 29 13t24 7q18 15 40-4m-13-3 14 2-7 12" fill="none" stroke="#25C77A" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" pathLength="1"/>
      <g className="welcome-pencil"><path d="m0 0 7-17 7 4-10 16Z" fill="#25C77A" stroke="#111418" strokeWidth="1.5"/><path d="m0 0 4 3-5 4Z" fill="#F3EADB" stroke="#111418"/></g>
      <g transform="translate(103 151)"><path d="m0 0 15 10-9 2-3 8Z" fill="#FF7F60" stroke="#111418" strokeWidth="1.5"/>
        <circle cx="22" cy="20" r="10" fill="#FF7F60" stroke="#111418" strokeWidth="2"/><text x="22" y="24" textAnchor="middle" fontSize="10" fontWeight="700" fill="#111418">S</text></g>
      <g transform="translate(236 48)"><path d="m0 0 15 10-9 2-3 8Z" fill="#B7F3D0" stroke="#111418" strokeWidth="1.5"/>
        <circle cx="22" cy="20" r="10" fill="#B7F3D0" stroke="#111418" strokeWidth="2"/><text x="22" y="24" textAnchor="middle" fontSize="10" fontWeight="700" fill="#111418">A</text></g>
    </g>
  </svg>
}
