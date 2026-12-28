import { useEffect, useRef, useState } from 'react'
import { googleClientId, loadGoogleIdentity } from '../services/googleAuth'

let initializedClient: string | undefined
const callbacks = new Map<symbol, (credential: string) => void>()
export function GoogleSignIn({ onCredential, disabled }: { onCredential: (credential: string) => void; disabled: boolean }) {
  const container = useRef<HTMLDivElement>(null)
  const callback = useRef(onCredential)
  const [error, setError] = useState('')
  useEffect(() => { callback.current = onCredential }, [onCredential])
  useEffect(() => {
    let active = true
    const element = container.current
    const clientId = googleClientId
    if (!clientId || !element) return
    const registration = Symbol()
    callbacks.set(registration, credential => callback.current(credential))
    void loadGoogleIdentity().then(identity => {
      if (!active) return
      if (initializedClient !== clientId) {
        identity.initialize({
          client_id: clientId,
          callback: response => {
            if (response.credential) [...callbacks.values()].at(-1)?.(response.credential)
          },
        })
        initializedClient = clientId
      }
      element.replaceChildren()
      identity.renderButton(element, { theme: 'outline', size: 'large', width: Math.min(360, element.clientWidth || 300), text: 'continue_with' })
    }).catch(() => { if (active) setError('Google sign-in could not load. Check your connection and try again.') })
    return () => { active = false; callbacks.delete(registration); element.replaceChildren() }
  }, [])
  return <div>
    <div ref={container} inert={disabled} aria-label="Google sign-in"/>
    {error && <p role="alert" className="field-error">{error}</p>}
  </div>
}
