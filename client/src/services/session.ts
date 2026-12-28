const key = 'collabcanvas:bearer-session'

export function sessionToken(): string | null {
  return sessionStorage.getItem(key) ?? localStorage.getItem(key)
}
export function saveSessionToken(token: string, remember: boolean) {
  sessionStorage.removeItem(key)
  localStorage.removeItem(key)
  ;(remember ? localStorage : sessionStorage).setItem(key, token)
}
export function clearSessionToken() {
  sessionStorage.removeItem(key)
  localStorage.removeItem(key)
}
export function bearerHeaders(): Record<string, string> {
  const token = sessionToken()
  return token ? { Authorization: 'Bearer ' + token } : {}
}
