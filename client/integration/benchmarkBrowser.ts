import { io, type Socket } from 'socket.io-client'
let socket: Socket
let ackCallbackAt = 0
const received = new Map<string, number>()
const epoch = () => performance.timeOrigin + performance.now()
function emit(event: string, data?: unknown): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const callback = (error: Error | null, reply: { ok?: boolean; data?: unknown; error?: { message: string } }) => {
      ackCallbackAt = epoch()
      if (error || reply?.ok === false) reject(error ?? new Error(reply.error?.message))
      else resolve(reply?.data)
    }
    if (data === undefined) socket.timeout(30000).emit(event, callback)
    else socket.timeout(30000).emit(event, data, callback)
  })
}
export async function join(boardId: string) {
  socket = io({ withCredentials: true, forceNew: true })
  for (const name of ['element:created', 'element:updated', 'element:deleted'])
    socket.on(name, (event: { operationId: string }) => received.set(event.operationId, epoch()))
  await new Promise<void>((resolve, reject) => { socket.once('connect', resolve); socket.once('connect_error', reject) })
  await emit('board:join', { boardId })
  return await emit('board:sync:request', { boardId }) as { revision: number }
}
export async function ping() {
  const start = epoch()
  const serverAt = await new Promise<number>((resolve, reject) =>
    socket.timeout(10000).emit('bench:ping', (err: Error | null, at: number) => err ? reject(err) : resolve(at)))
  const end = epoch()
  return { rtt: end - start, offset: serverAt - (start + end) / 2 }
}
export async function mutate(boardId: string, operationId: string, revision: number, elementId: string, x: number) {
  const start = epoch()
  const result = await emit('element:update', { boardId, operationId, revision, type: 'update', elementId, changes: { x } }) as { revision: number }
  const end = epoch()
  return { start, ackMs: end - start, revision: result.revision, ackProcessingMs: end - ackCallbackAt }
}
export function receipt(id: string) { return received.get(id) ?? null }
export function close() { socket?.disconnect() }
