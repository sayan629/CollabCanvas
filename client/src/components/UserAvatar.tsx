import { useState } from 'react'
import type { MockUser } from '../services/auth'

export function UserAvatar({ user }: { user: MockUser }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const url = user.imageUrl?.startsWith('https://') ? user.imageUrl : null
  return <span className="user-avatar" title={user.name} aria-label={user.name}>
    {url && failedUrl !== url
      ? <img src={url} alt="" referrerPolicy="no-referrer" onError={() => setFailedUrl(url)}/>
      : <span aria-hidden="true">{user.name.trim()[0]?.toUpperCase() ?? '?'}</span>}
  </span>
}
