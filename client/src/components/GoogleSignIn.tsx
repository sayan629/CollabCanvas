import { useEffect, useRef, useState } from 'react'
import { googleClientId, loadGoogleIdentity } from '../services/googleAuth'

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
    void loadGoogleIdentity().then(identity => {
      if (!active) return
      identity.initialize({
        client_id: clientId,
        callback: response => {
          if (active && response.credential) callback.current(response.credential)
        },
      })
      element.replaceChildren()
      identity.renderButton(element, { theme: 'outline', size: 'large', width: Math.min(360, element.clientWidth || 300), text: 'continue_with' })
    }).catch(() => { if (active) setError('Google sign-in could not load. Check your connection and try again.') })
    return () => { active = false; element.replaceChildren() }
  }, [])
  return <div>
    <div ref={container} inert={disabled} aria-label="Google sign-in"/>
    {error && <p role="alert" className="field-error">{error}</p>}
  </div>
}
