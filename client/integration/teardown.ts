export default async function teardown() {
  const response = await fetch('http://127.0.0.1:5011/__test_shutdown', {
    method: 'POST', headers: { 'x-e2e-control': 'local-test-only' },
  })
  if (!response.ok) throw new Error('Could not clean up the isolated E2E database.')
}
