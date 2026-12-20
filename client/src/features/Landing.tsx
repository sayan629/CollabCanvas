import { useEffect, useId, useRef, useState, type FormEvent, type PointerEvent } from 'react'
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react'
import { ArrowDown, ArrowRight, ArrowUpRight, Eye, EyeOff, Layers3, MousePointer2, PenLine, RotateCcw, Square, Type, X } from 'lucide-react'
import { ThemeToggle } from '../components/ui'

export function Brand() {
  return <span className="landing-brand"><span className="landing-mark" aria-hidden="true">
    <svg viewBox="0 0 40 40" fill="none"><path d="M8 12 20 5l12 7-12 7L8 12Z" fill="currentColor"/>
      <path d="m8 19 12 7 12-7M8 26l12 7 12-7" stroke="currentColor" strokeWidth="3" strokeLinejoin="round"/></svg>
  </span>CollabCanvas</span>
}

function BoardPreview() {
  const reduced = useReducedMotion()
  const [tool, setTool] = useState('Select')
  const [selected, setSelected] = useState(false)
  const [notes, setNotes] = useState<{ x: number; y: number; shape: boolean }[]>([])
  const [strokes, setStrokes] = useState<string[]>([])
  const [drawing, setDrawing] = useState(false)
  const tools = [{ name: 'Select', icon: MousePointer2 }, { name: 'Pen', icon: PenLine }, { name: 'Shape', icon: Square }, { name: 'Note', icon: Type }]
  function point(event: PointerEvent<SVGSVGElement>) {
    const bounds = event.currentTarget.getBoundingClientRect()
    return { x: (event.clientX - bounds.left) / bounds.width * 520, y: (event.clientY - bounds.top) / bounds.height * 360 }
  }
  function start(event: PointerEvent<SVGSVGElement>) {
    const p = point(event)
    if (tool === 'Pen') {
      event.currentTarget.setPointerCapture(event.pointerId)
      setDrawing(true); setStrokes((old) => [...old, `M ${p.x} ${p.y}`])
    } else if (tool === 'Note' || tool === 'Shape') {
      setNotes((old) => [...old, { ...p, shape: tool === 'Shape' }]); setSelected(false)
    } else setSelected((old) => !old)
  }
  function move(event: PointerEvent<SVGSVGElement>) {
    if (!drawing) return
    const p = point(event)
    setStrokes((old) => [...old.slice(0, -1), `${old[old.length - 1]} L ${p.x} ${p.y}`])
  }
  return <div className="preview-wrap">
    <div className="preview-window">
      <div className="preview-title"><span className="window-dots"><i /><i /><i /></span><span>Studio / Product kickoff</span><span className="preview-live"><i /> Live</span></div>
      <div className="preview-board">
        <svg className="board-art" viewBox="0 0 520 360" preserveAspectRatio="none" role="img" aria-label="Interactive sample whiteboard. Choose a tool and draw or add a shape."
          onPointerDown={start} onPointerMove={move} onPointerUp={() => setDrawing(false)} onPointerCancel={() => setDrawing(false)}>
          <defs><pattern id="dots" width="18" height="18" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.1" fill="currentColor" opacity=".18"/></pattern>
            <marker id="arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0 0 8 4 0 8" fill="#707981"/></marker></defs>
          <rect width="520" height="360" fill="url(#dots)" />
          <text x="32" y="43" fill="currentColor" fontSize="11" letterSpacing="2" fontWeight="700">IDEATION BOARD</text>
          <g transform="translate(43 74) rotate(-5 65 48)">
            <rect width="130" height="98" rx="5" fill="#B7F3D0"/><text x="12" y="25" fontSize="13" fontWeight="700" fill="#111418">Research</text>
            <path d="M13 40h92M13 50h75M13 60h83" stroke="#111418" opacity=".35" strokeWidth="3" strokeLinecap="round"/>
          </g>
          <path d="M183 115 Q221 91 254 124" fill="none" stroke="#707981" strokeWidth="2" markerEnd="url(#arrow)"/>
          <g transform="translate(267 82) rotate(5 70 50)">
            <rect width="140" height="100" rx="5" fill="#25C77A"/><text x="13" y="26" fontSize="14" fontWeight="700" fill="#111418">Big idea</text>
            <path d="m16 70 22-22 20 14 27-30 34 22" fill="none" stroke="#111418" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
          </g>
          <path d="M330 194 Q320 227 265 246" fill="none" stroke="#707981" strokeWidth="2" markerEnd="url(#arrow)"/>
          <g transform="translate(109 218)">
            <rect width="145" height="83" rx="8" fill="#E7FFF2" stroke="#707981" strokeWidth="1.5"/>
            <text x="15" y="27" fill="#111418" fontSize="14" fontWeight="700">Next steps</text>
            <path d="m16 44 4 4 7-9 M36 44h83 M16 61h9 M36 61h65" fill="none" stroke="#707981" strokeWidth="2" strokeLinecap="round"/>
            {selected && <rect x="-5" y="-5" width="155" height="93" rx="3" fill="none" stroke="#25C77A" strokeWidth="2" strokeDasharray="5 3"/>}
          </g>
          {notes.map((p, i) => p.shape
            ? <circle key={i} cx={p.x} cy={p.y} r="18" fill="#25C77A" stroke="#111418"/>
            : <g key={i}><rect x={p.x - 25} y={p.y - 20} width="50" height="40" rx="3" fill="#B7F3D0" stroke="#111418"/><path d={`M ${p.x - 16} ${p.y - 4} h 30 m -30 8 h 22`} stroke="#707981" strokeWidth="2"/></g>)}
          {strokes.map((d, i) => <path key={i} d={d} fill="none" stroke="#25C77A" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>)}
        </svg>
        <motion.div className="demo-cursor cursor-one" aria-hidden="true" animate={reduced ? { x: 0, y: 0 } : { x: [0, 22, 8, 0], y: [0, -12, 9, 0] }} transition={{ duration: 7, repeat: reduced ? 0 : Infinity, ease: 'easeInOut' }}><MousePointer2 size={19} fill="currentColor"/> Maya</motion.div>
        <motion.div className="demo-cursor cursor-two" aria-hidden="true" animate={reduced ? { x: 0, y: 0 } : { x: [0, -18, 5, 0], y: [0, 13, -7, 0] }} transition={{ duration: 8, repeat: reduced ? 0 : Infinity, ease: 'easeInOut' }}><MousePointer2 size={19} fill="currentColor"/> Leo</motion.div>
      </div>
      <div className="preview-tools" aria-label="Preview tools">{tools.map(({ name, icon: Icon }) => <button key={name} aria-pressed={tool === name} onClick={() => setTool(name)} title={name}><Icon size={17}/><span>{name}</span></button>)}
        <button aria-label="Reset preview" title="Reset preview" onClick={() => { setNotes([]); setStrokes([]); setSelected(false); setTool('Select') }}><RotateCcw size={16}/></button>
      </div>
    </div>
    <div className="floating-note" aria-hidden="true"><span>✳</span> Team idea</div>
    <div className="preview-caption"><span>01 / INTERACTIVE CANVAS</span><span>Try a tool ↗</span></div>
  </div>
}

function PasswordField({ confirm = false, register = false }: { confirm?: boolean; register?: boolean }) {
  const [visible, setVisible] = useState(false)
  const id = useId()
  const label = confirm ? 'Confirm password' : 'Password'
  return <div className="password-group"><label htmlFor={id}>{label}</label><span className="password-field">
    <input id={id} name={confirm ? 'confirm' : 'password'} type={visible ? 'text' : 'password'} minLength={8} required
      autoComplete={register ? 'new-password' : 'current-password'}
      onChange={confirm ? (event) => {
        const password = event.currentTarget.form?.elements.namedItem('password') as HTMLInputElement | null
        event.currentTarget.setCustomValidity(password?.value === event.currentTarget.value ? '' : 'Passwords must match')
      } : undefined}/>
    <button type="button" aria-label={`${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`} aria-pressed={visible}
      onClick={(event) => { event.preventDefault(); setVisible(!visible) }}>
      {visible ? <EyeOff size={18}/> : <Eye size={18}/>}
    </button>
  </span></div>
}

function AuthDialog({ mode, close, change }: { mode: 'login' | 'register'; close: () => void; change: (mode: 'login' | 'register') => void }) {
  const [done, setDone] = useState(false)
  const dialog = useRef<HTMLElement>(null)
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    const element = dialog.current
    const focusable = () => Array.from(element?.querySelectorAll<HTMLElement>('button, input, a[href]') ?? [])
    if (!element?.contains(document.activeElement)) focusable()[0]?.focus()
    function handleKey(event: KeyboardEvent) {
      if (event.key !== 'Tab') return
      const items = focusable()
      const first = items[0], last = items[items.length - 1]
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
    }
    document.addEventListener('keydown', handleKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', handleKey); document.body.style.overflow = overflow; previous?.focus() }
  }, [])
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    if (mode === 'register' && data.get('password') !== data.get('confirm')) {
      const confirm = event.currentTarget.elements.namedItem('confirm') as HTMLInputElement
      confirm.setCustomValidity('Passwords must match')
      confirm.reportValidity()
      return
    }
    sessionStorage.setItem('collabcanvas-demo-user', String(data.get('email')))
    setDone(true)
  }
  return <div className="dialog-backdrop" onClick={close}><section ref={dialog} className="auth-dialog" role="dialog" aria-modal="true" aria-labelledby="auth-title" onClick={(event) => event.stopPropagation()}
    onKeyDown={(event) => { if (event.key === 'Escape') close() }}>
    <button className="dialog-close" aria-label="Close dialog" onClick={close}><X size={20}/></button>
    <div className="landing-kicker">COLLABCANVAS / PREVIEW</div>
    <h2 id="auth-title">{done ? 'You’re in.' : mode === 'login' ? 'Welcome back.' : 'Start creating.'}</h2>
    {done ? <><p>Your demo session is ready. The full workspace is coming in a later phase.</p><button className="landing-cta" onClick={close}>Back to landing <ArrowRight size={18}/></button></> :
      <form onSubmit={submit}>
        {mode === 'register' && <label>Name<input name="name" required autoFocus /></label>}
        <label>Email<input name="email" type="email" required autoFocus={mode === 'login'}/></label>
        <PasswordField register={mode === 'register'} />
        {mode === 'register' && <PasswordField confirm register />}
        {mode === 'login' && <label className="remember"><input type="checkbox" name="remember"/> Remember session</label>}
        <button className="landing-cta" type="submit">{mode === 'login' ? 'Log in' : 'Create account'} <ArrowRight size={18}/></button>
        <p className="demo-disclaimer">Local UI preview. No real account is created.</p>
        <button type="button" className="text-link" onClick={() => change(mode === 'login' ? 'register' : 'login')}>{mode === 'login' ? 'Create an account' : 'Already have an account? Log in'}</button>
      </form>}
  </section></div>
}

export function Landing() {
  const [auth, setAuth] = useState<'login' | 'register' | null>(null)
  const reduced = useReducedMotion()
  const { scrollYProgress } = useScroll()
  const drift = useTransform(scrollYProgress, [0, .5], [0, 35])
  return <div className="landing">
    <header className="landing-nav"><a href="/" aria-label="CollabCanvas home"><Brand /></a>
      <nav aria-label="Main navigation"><a href="#features">Features</a><a href="#how-it-works">How it works</a></nav>
      <div className="nav-actions"><ThemeToggle/><button className="nav-login" onClick={() => setAuth('login')}>Log in</button><button className="landing-cta small" onClick={() => setAuth('register')}>Get started <ArrowUpRight size={16}/></button></div>
    </header>
    <main>
      <section className="landing-hero">
        <div className="hero-copy">
          <motion.div className="landing-kicker" initial={reduced ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}><i/> THE COLLABORATIVE WHITEBOARD</motion.div>
          <h1 aria-label="Ideas in motion."><motion.span initial={reduced ? false : { y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: .5 }}>Ideas in</motion.span><motion.span initial={reduced ? false : { y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: .5, delay: .1 }}>motion<span className="hero-dot">.</span></motion.span></h1>
          <p>Think, sketch and build together on one infinite canvas. Bring your whole team into the creative process.</p>
          <div className="hero-actions"><button className="landing-cta" onClick={() => setAuth('register')}>Start creating <ArrowUpRight size={19}/></button>
            <a className="explore-link" href="#how-it-works">See how it works <ArrowDown size={16}/></a></div>
          <div className="hero-foot"><span className="avatar-stack"><b>M</b><b>L</b><b>S</b></span><span>Made for teams that think visually</span></div>
        </div>
        <div className="hero-preview"><motion.div style={{ y: reduced ? 0 : drift }} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: .65, delay: .12 }}><BoardPreview /></motion.div></div>
      </section>
      <div className="marquee" tabIndex={0} aria-label="Brainstorm, sketch, map, plan, create"><div className="marquee-track">
        {[0, 1].map((n) => <div className="marquee-group" key={n} aria-hidden={n === 1}>{['Brainstorm', 'Sketch', 'Map', 'Plan', 'Create'].map((word) => <span key={word}>{word}<i>✳</i></span>)}</div>)}
      </div></div>
      <RevealSection id="features">
        <div className="story-heading"><div className="landing-kicker">01 / THE WORKSPACE</div><h2>From first thought<br/>to shared direction.</h2><p>Give every idea a place to grow with tools designed for visual collaboration.</p></div>
        <div className="feature-story">
          <div className="feature-illustration"><FeatureArt /></div>
          <div className="feature-copy"><Layers3 size={26}/><h3>One canvas, endless possibility.</h3><p>Sketch freely, arrange shapes and connect ideas with sticky notes and images. Zoom out to see the bigger picture or dive into the details.</p></div>
        </div>
        <div className="feature-story reverse">
          <div className="feature-illustration presence-art"><PresenceArt /></div>
          <div className="feature-copy"><MousePointer2 size={26}/><h3>See the team in real time.</h3><p>Follow live cursors, share a board link and work side by side. Set editor or viewer access for every collaborator.</p></div>
        </div>
      </RevealSection>
      <RevealSection id="how-it-works">
        <div className="story-heading"><div className="landing-kicker">02 / HOW IT WORKS</div><h2>Make space for ideas.</h2></div>
        <div className="steps">{[['01', 'Create a board', 'Open a fresh canvas for your next project.'], ['02', 'Invite your team', 'Share a link and choose their access.'], ['03', 'Build together', 'Sketch, organize and refine in real time.']].map(([n, title, body]) => <div key={n}><span>{n}</span><h3>{title}</h3><p>{body}</p></div>)}</div>
      </RevealSection>
      <RevealSection id="get-started"><div className="final-cta"><div><div className="landing-kicker">YOUR NEXT SESSION</div><h2>Bring ideas to life.</h2></div><button className="landing-cta" onClick={() => setAuth('register')}>Get started <ArrowUpRight size={19}/></button></div></RevealSection>
    </main>
    <footer className="landing-footer"><div><Brand/><p>Visual collaboration for curious teams.</p></div><nav aria-label="Footer navigation"><a href="#features">Features</a><a href="#how-it-works">How it works</a><a href="/design-system">Design system</a></nav><span>© CollabCanvas</span></footer>
    {auth && <AuthDialog key={auth} mode={auth} close={() => setAuth(null)} change={setAuth}/>}
  </div>
}

function RevealSection({ id, children }: { id: string; children: React.ReactNode }) {
  const reduced = useReducedMotion()
  return <motion.section id={id} className="story-section" initial={reduced ? false : { opacity: 0, y: 28 }}
    whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: .12 }} transition={{ duration: .5 }}>{children}</motion.section>
}

function FeatureArt() {
  const reduced = useReducedMotion()
  return <svg viewBox="0 0 380 240" aria-hidden="true"><rect x="42" y="27" width="188" height="142" rx="12" fill="#B7F3D0" transform="rotate(-8 136 98)"/>
    <motion.g animate={reduced ? { y: 0 } : { y: [0, -5, 0] }} transition={{ duration: 5, repeat: reduced ? 0 : Infinity }}><rect x="132" y="70" width="180" height="130" rx="12" fill="#25C77A"/>
      <circle cx="184" cy="121" r="24" fill="#111418"/><rect x="217" y="98" width="48" height="48" rx="5" fill="#E7FFF2"/></motion.g>
    <path d="M67 191h67" stroke="#707981" strokeWidth="3" strokeLinecap="round"/><path d="m68 183 15-16 14 9 25-30" fill="none" stroke="#111418" strokeWidth="3"/></svg>
}
function PresenceArt() {
  const reduced = useReducedMotion()
  return <svg viewBox="0 0 380 240" aria-hidden="true"><path d="M45 170 Q95 30 186 110 T333 63" fill="none" stroke="#707981" strokeWidth="2" strokeDasharray="5 7"/>
    <motion.g animate={reduced ? { x: 0, y: 0 } : { x: [0, 12, 0], y: [0, -8, 0] }} transition={{ duration: 5, repeat: reduced ? 0 : Infinity }}>
      <path d="m111 67 10 38 9-13 16-4Z" fill="#25C77A" stroke="#111418" strokeWidth="2"/><rect x="130" y="100" width="63" height="24" rx="5" fill="#25C77A"/><text x="142" y="116" fill="#111418" fontSize="12" fontWeight="700">Maya</text>
    </motion.g><path d="m256 131 10 38 9-13 16-4Z" fill="#B7F3D0" stroke="#111418" strokeWidth="2"/><rect x="275" y="164" width="53" height="24" rx="5" fill="#B7F3D0"/><text x="287" y="180" fill="#111418" fontSize="12" fontWeight="700">Leo</text></svg>
}
