import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
const origin = 'http://127.0.0.1:5175'
function stats(values: number[]) {
  const a = [...values].sort((x, y) => x - y)
  const p = (q: number) => +a[Math.max(0, Math.ceil(q * a.length) - 1)].toFixed(2)
  return { n: a.length, min: p(0), p50: p(.5), p95: p(.95), p99: p(.99), max: p(1) }
}
test('repeatable Atlas mutation latency benchmark', async ({ browser, request }) => {
  test.setTimeout(600000)
  const contexts = await Promise.all([browser.newContext({ baseURL: origin }), browser.newContext({ baseURL: origin })])
  const pages = await Promise.all(contexts.map(c => c.newPage()))
  async function post(index: number, path: string, data: unknown) {
    const r = await contexts[index].request.post(origin + path, { headers: { Origin: origin }, data })
    expect(r.ok(), path + ' ' + r.status()).toBeTruthy()
    return r.json()
  }
  try {
    for (let i = 0; i < 2; i++) {
      await post(i, '/api/auth/register', { name: 'bench' + i, email: 'bench' + i + '@example.com', password: 'Canvas123' })
      await pages[i].goto('/')
    }
    const board = (await post(0, '/api/v1/boards', { title: 'Benchmark' })).board
    const path = '/api/v1/boards/' + board.id
    const invite = (await post(0, path + '/invitations', { role: 'editor' })).invitation
    await post(1, '/api/v1/invitations/' + invite.token + '/accept', {})
    const elementId = randomUUID()
    const snapshot = await (await contexts[0].request.get(origin + path + '/elements')).json()
    await post(0, path + '/elements', { operationId: randomUUID(), revision: snapshot.revision, element: { id: elementId,
      data: { type: 'shape', shape: 'rectangle', x: 0, y: 0, w: 20, h: 20, stroke: '#111418', fill: '#B7F3D0', width: 3, fontSize: 24, opacity: 1, rotation: 0 } } })
    const revisions = await Promise.all(pages.map(p => p.evaluate(async id => {
      const modulePath = '/integration/benchmarkBrowser.ts'
      const bench = await import(/* @vite-ignore */ modulePath) as typeof import('../integration/benchmarkBrowser')
      return (await bench.join(id)).revision
    }, board.id as string)))
    let revision = revisions[0]
    const samples: Record<string, number[]> = {}
    const add = (key: string, value: number) => { (samples[key] ??= []).push(value) }
    const offsets: number[] = []
    for (const page of pages) {
      const pings: { rtt: number; offset: number }[] = []
      for (let i = 0; i < 30; i++) {
        const ping = await page.evaluate(async () => {
          const modulePath = '/integration/benchmarkBrowser.ts'
          return (await import(/* @vite-ignore */ modulePath)).ping() as Promise<{ rtt: number; offset: number }>
        })
        pings.push(ping)
        add('pingRttMs', ping.rtt)
      }
      const best = pings.reduce((a, b) => a.rtt < b.rtt ? a : b)
      offsets.push(best.offset)
      add('clockOffsetUncertaintyMs', best.rtt / 2)
    }
    for (let i = 0; i < 105; i++) {
      const id = randomUUID(), sender = i % 2
      const result = await pages[sender].evaluate(async args => {
        const modulePath = '/integration/benchmarkBrowser.ts'
        return (await import(/* @vite-ignore */ modulePath)).mutate(...args)
      }, [board.id, id, revision, elementId, i + 1] as [string, string, number, string, number])
      revision = result.revision
      let receipt: number | null = null
      await expect.poll(async () => {
        receipt = await pages[1 - sender].evaluate(async operationId => {
          const modulePath = '/integration/benchmarkBrowser.ts'
          return (await import(/* @vite-ignore */ modulePath)).receipt(operationId) as number | null
        }, id)
        return receipt
      }).not.toBeNull()
      const timing = await (await request.get('http://127.0.0.1:5011/__bench_sample/' + id,
        { headers: { 'x-e2e-control': 'local-test-only' } })).json()
      const m = timing.marks as Record<string, number>
      expect(m.ackSent).toBeDefined()
      if (i < 5) continue
      add('ackMs', result.ackMs)
      add('senderToOtherMs', receipt! + offsets[1 - sender] - result.start - offsets[sender])
      add('clientToServerMs', timing.timeOrigin + m.handlerStart - result.start - offsets[sender])
      add('broadcastToOtherMs', receipt! + offsets[1 - sender] - (timing.timeOrigin + m.broadcastStart))
      add('clientAckProcessingMs', result.ackProcessingMs)
      add('handlerValidationAndQueueMs', m.serviceStart - m.handlerStart)
      add('transactionAndServiceMs', m.committed - m.serviceStart)
      add('serverHandlerMs', m.ackSent - m.handlerStart)
      add('authorizationClaimMs', m.authorized - m.serviceStart)
      add('receiptWriteMs', m.receiptWritten - m.authorized)
      add('writesMs', m.writesDone - m.receiptWritten)
      add('commitAndCleanupMs', m.committed - m.writesDone)
      add('broadcastDispatchMs', m.broadcastDone - m.broadcastStart)
      add('postCommitToAckMs', m.ackSent - m.committed)
    }
    const plans = await (await request.get('http://127.0.0.1:5011/__bench_plan/' + board.id,
      { headers: { 'x-e2e-control': 'local-test-only' } })).json()
    console.log('QUERY_PLANS ' + JSON.stringify(plans))
    samples.estimatedOneWayPingMs = samples.pingRttMs.map(ms => ms / 2)
    console.log('BENCHMARK ' + JSON.stringify(Object.fromEntries(Object.entries(samples).map(([k,v]) => [k, stats(v)]))))
    await Promise.all(pages.map(p => p.evaluate(async () => {
      const modulePath = '/integration/benchmarkBrowser.ts'
      ;(await import(/* @vite-ignore */ modulePath)).close()
    })))
  } finally { await Promise.all(contexts.map(c => c.close())) }
})
