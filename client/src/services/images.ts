import { apiOrigin, ApiFailure } from './api'
import { bearerHeaders, clearSessionToken } from './session'

export type UploadedImage = { id: string; name: string; width: number; height: number }
const path = (boardId: string, imageId?: string) => '/api/v1/uploads/images' +
  (imageId ? '/' + encodeURIComponent(imageId) : '') + '?boardId=' + encodeURIComponent(boardId)
const uploadKeys = new WeakMap<Blob, Map<string, string>>()
export function uploadImage(boardId: string, blob: Blob, name: string, progress: (percent: number) => void) {
  return new Promise<UploadedImage>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', apiOrigin + path(boardId))
    xhr.withCredentials = !apiOrigin
    if (apiOrigin) for (const [name, value] of Object.entries(bearerHeaders())) xhr.setRequestHeader(name, value)
    const keys = uploadKeys.get(blob) ?? new Map<string, string>()
    uploadKeys.set(blob, keys)
    const key = keys.get(boardId) ?? crypto.randomUUID()
    keys.set(boardId, key)
    xhr.setRequestHeader('Idempotency-Key', key)
    xhr.timeout = 120000
    xhr.upload.onprogress = event => { if (event.lengthComputable) progress(Math.round(event.loaded / event.total * 100)) }
    xhr.onerror = xhr.ontimeout = () => reject(new Error('Upload interrupted. Check your connection and retry.'))
    xhr.onload = () => {
      let data
      try { data = JSON.parse(xhr.responseText) as { image: UploadedImage; error?: { message: string; code: string } } }
      catch { reject(new Error('Invalid upload response.')); return }
      if (xhr.status >= 200 && xhr.status < 300) resolve(data.image)
      else {
        if (xhr.status === 401) {
          clearSessionToken()
          window.dispatchEvent(new Event('collabcanvas:session-expired'))
        }
        reject(new ApiFailure(xhr.status, data.error?.code ?? 'UPLOAD_FAILED', data.error?.message ?? 'Upload failed.'))
      }
    }
    const form = new FormData()
    form.append('file', blob, name)
    xhr.send(form)
  })
}
export async function readImage(boardId: string, id: string) {
  const response = await fetch(apiOrigin + path(boardId, id), { credentials: apiOrigin ? 'omit' : 'include', headers: apiOrigin ? bearerHeaders() : {} })
  if (response.status === 401) {
    clearSessionToken()
    window.dispatchEvent(new Event('collabcanvas:session-expired'))
  }
  if (!response.ok) throw new Error('Image is unavailable.')
  return response.blob()
}
export async function deleteImage(boardId: string, id: string) {
  const response = await fetch(apiOrigin + path(boardId, id), { method: 'DELETE', credentials: apiOrigin ? 'omit' : 'include', headers: apiOrigin ? bearerHeaders() : {} })
  if (!response.ok) throw new Error('Image could not be deleted.')
}
