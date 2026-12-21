import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { ArrowRight, Eye, EyeOff, X } from 'lucide-react'
import { authService } from '../services/auth'
import { useAuth } from '../store/auth'
import { GoogleSignIn } from '../components/GoogleSignIn'
import { googleClientId } from '../services/googleAuth'
import { legacyFixtures } from '../services/api'
import { ApiFailure } from '../services/api'

type Mode = 'login' | 'register'
type Errors = Partial<Record<'name' | 'email' | 'password' | 'confirm' | 'form', string>>

function PasswordField({ confirm = false, register = false, error }: { confirm?: boolean; register?: boolean; error?: string }) {
  const [visible, setVisible] = useState(false)
  const id = useId()
  const label = confirm ? 'Confirm password' : 'Password'
  return <div className="password-group"><label htmlFor={id}>{label}</label><span className="password-field">
    <input id={id} name={confirm ? 'confirm' : 'password'} type={visible ? 'text' : 'password'} required
      autoComplete={register ? 'new-password' : 'current-password'} aria-invalid={!!error} aria-describedby={error ? id + '-error' : undefined}/>
    <button type="button" aria-label={`${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`} aria-pressed={visible} onClick={() => setVisible(!visible)}>
      {visible ? <EyeOff size={18}/> : <Eye size={18}/>}
    </button>
  </span>{error && <span className="field-error" id={id + '-error'}>{error}</span>}</div>
}

export function AuthDialog({ mode, close, change, success }: { mode: Mode; close: () => void; change: (mode: Mode) => void; success: () => void }) {
  const [errors, setErrors] = useState<Errors>({})
  const [loading, setLoading] = useState(false)
  const [googlePicker, setGooglePicker] = useState(false)
  const [rememberGoogle, setRememberGoogle] = useState(false)
  const [linkCredential, setLinkCredential] = useState<string | null>(null)
  const busy = useRef(false)
  const mounted = useRef(true)
  const dialog = useRef<HTMLElement>(null)
  const reduced = useReducedMotion()
  const setUser = useAuth(s => s.setUser)
  useEffect(() => {
    mounted.current = true
    const previous = document.activeElement as HTMLElement | null
    const element = dialog.current
    const focusable = () => Array.from(element?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), a[href], iframe') ?? [])
    if (!element?.contains(document.activeElement)) element?.querySelector('input')?.focus()
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape' && !busy.current) { close(); return }
      if (event.key !== 'Tab') return
      const items = focusable()
      if (event.shiftKey && document.activeElement === items[0]) { event.preventDefault(); items.at(-1)?.focus() }
      else if (!event.shiftKey && document.activeElement === items.at(-1)) { event.preventDefault(); items[0]?.focus() }
    }
    document.addEventListener('keydown', handleKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      mounted.current = false
      document.removeEventListener('keydown', handleKey)
      document.body.style.overflow = overflow
      previous?.focus()
    }
  }, [close])
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy.current) return
    const form = event.currentTarget
    const data = new FormData(form)
    const name = String(data.get('name') ?? '').trim()
    const email = String(data.get('email') ?? '').trim()
    const password = String(data.get('password') ?? '')
    const next: Errors = {}
    if (mode === 'register' && !name) next.name = 'Enter your name.'
    else if (mode === 'register' && name.length > 80) next.name = 'Use at most 80 characters.'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) next.email = 'Enter a valid email address.'
    if (!password) next.password = 'Enter your password.'
    else if (mode === 'register' && (password.length < 8 || !/[a-zA-Z]/.test(password) || !/[0-9]/.test(password))) {
      next.password = 'Use at least 8 characters, including a letter and a number.'
    }
    else if (mode === 'register' && new TextEncoder().encode(password).length > 72) next.password = 'Use at most 72 bytes.'
    if (mode === 'register' && password !== data.get('confirm')) next.confirm = 'Passwords must match.'
    setErrors(next)
    if (Object.keys(next).length) {
      const field = Object.keys(next)[0]
      ;(form.elements.namedItem(field) as HTMLInputElement | null)?.focus()
      return
    }
    busy.current = true
    setLoading(true)
    try {
      const user = mode === 'register'
        ? await authService.register({ name, email, password })
        : await authService.login({ email, password }, data.has('remember'))
      setUser(user)
      success()
    } catch (error) {
      if (mounted.current) setErrors({ form: error instanceof Error ? error.message : 'Local preview storage is unavailable.' })
    } finally {
      busy.current = false
      if (mounted.current) setLoading(false)
    }
  }
  function clearErrors(event: React.FormEvent<HTMLFormElement>) {
    const field = (event.target as HTMLInputElement).name
    if (!field) return
    setErrors(previous => {
      const next = { ...previous }
      if (field === 'name' || field === 'email' || field === 'password' || field === 'confirm') delete next[field]
      delete next.form
      return next
    })
  }
  async function mockGoogle() {
    if (busy.current) return
    busy.current = true
    setLoading(true)
    try {
      const user = await authService.loginWithGoogle(rememberGoogle)
      setUser(user)
      success()
    } catch (error) {
      if (mounted.current) setErrors({ form: error instanceof Error ? error.message : 'Local preview unavailable.' })
    } finally {
      busy.current = false
      if (mounted.current) setLoading(false)
    }
  }
  async function realGoogle(credential: string) {
    if (busy.current) return
    busy.current = true
    setLoading(true)
    setErrors({})
    try {
      const user = await authService.google(credential, mode === 'register' || rememberGoogle)
      setUser(user)
      success()
    } catch (error) {
      if (error instanceof ApiFailure && error.code === 'LINK_REQUIRED') { setLinkCredential(credential); return }
      if (mounted.current) setErrors({ form: error instanceof Error ? error.message : 'Google sign-in failed.' })
    } finally {
      busy.current = false
      if (mounted.current) setLoading(false)
    }
  }
  async function linkAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!linkCredential || busy.current) return
    const data = new FormData(event.currentTarget)
    busy.current = true; setLoading(true); setErrors({})
    let authenticated = false
    try {
      const user = await authService.login({ email: String(data.get('email')), password: String(data.get('password')) }, false)
      authenticated = true
      await authService.linkGoogle(linkCredential, String(data.get('password')))
      setUser(user); success()
    } catch (error) {
      if (authenticated) await authService.logout().catch(() => {})
      if (mounted.current) setErrors({ form: error instanceof Error ? error.message : 'Account linking failed.' })
    } finally { busy.current = false; if (mounted.current) setLoading(false) }
  }
  return <div className="dialog-backdrop" onClick={() => { if (!busy.current) close() }}>
    <motion.section ref={dialog} className="auth-dialog" role="dialog" aria-modal="true" aria-labelledby="auth-title"
      initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .18 }}
      onClick={event => event.stopPropagation()}>
      <button className="dialog-close" aria-label="Close dialog" disabled={loading} onClick={close}><X size={20}/></button>
      <div className="landing-kicker">COLLABCANVAS / PREVIEW</div>
      <h2 id="auth-title">{mode === 'login' ? 'Welcome back.' : 'Start creating.'}</h2>
      {linkCredential ? <form onSubmit={linkAccount}>
        <p>Sign in to your existing account to link this Google identity.</p>
        <label className="password-group">Email<input name="email" type="email" required autoComplete="email"/></label>
        <PasswordField/>
        {errors.form && <p role="alert" className="field-error">{errors.form}</p>}
        <button className="landing-cta" disabled={loading}>Link Google account</button>
        <button type="button" className="text-link" disabled={loading} onClick={() => { setLinkCredential(null); setErrors({}) }}>Cancel</button>
      </form> : googlePicker ? <div className="mock-google-picker">
        <p>Choose the simulated Google account. No Google connection is made.</p>
        <button className="dash-secondary" disabled={loading} onClick={mockGoogle}>Google Studio · Continue</button>
        <label className="remember"><input type="checkbox" checked={rememberGoogle} onChange={event => setRememberGoogle(event.target.checked)}/> Remember session</label>
        <button className="text-link" onClick={() => setGooglePicker(false)}>Back to email</button>
        {errors.form && <p role="alert" className="field-error">{errors.form}</p>}
      </div> : <>
      {googleClientId
        ? <GoogleSignIn disabled={loading} onCredential={credential => { void realGoogle(credential) }}/>
        : legacyFixtures ? <button className="google-preview-button" onClick={() => setGooglePicker(true)} disabled={loading}>Continue with Google <small>Preview</small></button>
          : <p className="demo-disclaimer">Google sign-in is not configured.</p>}
      {loading && googleClientId && <p role="status">Signing in…</p>}
      <div className="auth-divider">or use email</div>
      <form noValidate onSubmit={submit} onChange={clearErrors} aria-busy={loading}>
        {mode === 'register' && <div className="password-group"><label htmlFor="auth-name">Name</label>
          <input id="auth-name" name="name" autoComplete="name" required autoFocus aria-invalid={!!errors.name} aria-describedby={errors.name ? 'name-error' : undefined}/>
          {errors.name && <span className="field-error" id="name-error">{errors.name}</span>}</div>}
        <div className="password-group"><label htmlFor="auth-email">Email</label>
          <input id="auth-email" name="email" type="email" autoComplete="email" required autoFocus={mode === 'login'} aria-invalid={!!errors.email} aria-describedby={errors.email ? 'email-error' : undefined}/>
          {errors.email && <span className="field-error" id="email-error">{errors.email}</span>}</div>
        <PasswordField register={mode === 'register'} error={errors.password}/>
        {mode === 'register' && <PasswordField confirm register error={errors.confirm}/>}
        {mode === 'login' && <label className="remember"><input type="checkbox" name="remember" checked={rememberGoogle}
          onChange={event => setRememberGoogle(event.target.checked)}/> Remember session</label>}
        {errors.form && <p className="field-error" role="alert">{errors.form}</p>}
        <button className="landing-cta" type="submit" disabled={loading}>{loading ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Create account'} <ArrowRight size={18}/></button>
        {legacyFixtures && <p className="demo-disclaimer">Local preview only. Accounts are stored in this browser.</p>}
        <button type="button" className="text-link" disabled={loading} onClick={() => change(mode === 'login' ? 'register' : 'login')}>{mode === 'login' ? 'Create an account' : 'Already have an account? Log in'}</button>
      </form>
      </>}
    </motion.section>
  </div>
}
