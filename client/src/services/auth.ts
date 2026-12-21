export type MockUser = { id: string; name: string; email: string; imageUrl?: string | null }
type Account = MockUser & { salt?: string; hash?: string; googleSubject?: string }
export type Registration = { name: string; email: string; password: string }
export type Credentials = { email: string; password: string }

// Replace this adapter with the server-backed implementation during integration.
export interface AuthService {
  getSession(): MockUser | null
  register(input: Registration): Promise<MockUser>
  login(input: Credentials, remember: boolean): Promise<MockUser>
  loginWithGoogle(remember: boolean): Promise<MockUser>
  logout(): void
}

const accountsKey = 'collabcanvas-preview-accounts'
const sessionKey = 'collabcanvas-preview-session'
const normalize = (email: string) => email.trim().toLowerCase()
const hex = (bytes: Uint8Array) => Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('')

async function derive(password: string, salt: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({
    name: 'PBKDF2', hash: 'SHA-256', iterations: 100_000,
    salt: Uint8Array.from(salt.match(/.{2}/g) ?? [], pair => parseInt(pair, 16)),
  }, key, 256)
  return hex(new Uint8Array(bits))
}
function accounts(): Account[] {
  const stored = localStorage.getItem(accountsKey)
  return stored ? JSON.parse(stored) as Account[] : []
}
function publicUser(account: Account): MockUser {
  return { id: account.id, name: account.name, email: account.email }
}
function startSession(account: Account, remember: boolean) {
  const user = publicUser(account)
  localStorage.removeItem(sessionKey)
  sessionStorage.removeItem(sessionKey)
  ;(remember ? localStorage : sessionStorage).setItem(sessionKey, JSON.stringify(user))
  return user
}
export const authService: AuthService = {
  getSession() {
    try {
      const stored = sessionStorage.getItem(sessionKey) ?? localStorage.getItem(sessionKey)
      if (!stored) return null
      const user = JSON.parse(stored) as MockUser
      const account = accounts().find(a => a.id === user.id)
      return account ? publicUser(account) : null
    } catch { return null }
  },
  async register(input) {
    const email = normalize(input.email)
    if (!input.name.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || input.password.length < 8 || !/[a-zA-Z]/.test(input.password) || !/[0-9]/.test(input.password)) {
      throw new Error('Please check your account details.')
    }
    if (accounts().some(a => a.email === email)) throw new Error('An account with this email already exists.')
    const salt = hex(crypto.getRandomValues(new Uint8Array(16)))
    const hash = await derive(input.password, salt)
    const current = accounts()
    if (current.some(a => a.email === email)) throw new Error('An account with this email already exists.')
    const account = { id: crypto.randomUUID(), name: input.name.trim(), email, salt, hash }
    localStorage.setItem(accountsKey, JSON.stringify([...current, account]))
    return startSession(account, false)
  },
  async login(input, remember) {
    const account = accounts().find(a => a.email === normalize(input.email))
    if (!account?.salt || !account.hash || await derive(input.password, account.salt) !== account.hash) throw new Error('Email or password is incorrect.')
    return startSession(account, remember)
  },
  async loginWithGoogle(remember) {
    // Local fixture only. No Google request or credential is used.
    const subject = 'preview-google-studio'
    const current = accounts()
    let account = current.find(a => a.googleSubject === subject)
    if (!account) {
      const email = 'google-studio@example.com'
      if (current.some(a => a.email === email)) throw new Error('This email belongs to an existing account. Use email and password.')
      account = { id: crypto.randomUUID(), name: 'Google Studio', email, googleSubject: subject }
      localStorage.setItem(accountsKey, JSON.stringify([...current, account]))
    }
    return startSession(account, remember)
  },
  logout() {
    localStorage.removeItem(sessionKey)
    sessionStorage.removeItem(sessionKey)
  },
}
