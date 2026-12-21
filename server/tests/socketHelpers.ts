import { io as connectClient, type Socket as ClientSocket } from 'socket.io-client'
export type Reply<T = unknown> = { ok: true; data: T } | { ok: false; error: { code: string; message: string } }
export function send<T = unknown>(socket: ClientSocket, event: string, payload: object): Promise<Reply<T>> {
  return new Promise((resolve, reject) => {
    socket.timeout(10000).emit(event, payload, (error: Error | null, reply: Reply<T>) => error ? reject(error) : resolve(reply))
  })
}
export function openSocket(url: string, origin: string, cookie?: string) {
  return connectClient(url, {
    autoConnect: false, forceNew: true, reconnection: false, transports: ['websocket'],
    extraHeaders: { Origin: origin, ...(cookie ? { Cookie: cookie } : {}) },
  })
}
export function connect(socket: ClientSocket): Promise<void> {
  return new Promise((resolve, reject) => {
    const success = () => { socket.off('connect_error', failure); resolve() }
    const failure = (error: Error) => { socket.off('connect', success); reject(error) }
    socket.once('connect', success)
    socket.once('connect_error', failure)
    socket.connect()
  })
}
