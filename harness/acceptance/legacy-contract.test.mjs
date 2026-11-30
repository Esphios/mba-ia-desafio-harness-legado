import test from 'node:test'
import assert from 'node:assert/strict'

// Caracterização adicional; a blackbox upstream continua sendo o contrato oficial.
const base = process.env.API_URL
assert.ok(base, 'W0: informe API_URL de uma cópia descartável com seed, API e worker ativos')
async function request(path, options) {
  const response = await fetch(new URL(path, base), options)
  return { status: response.status, body: await response.json() }
}
const json = (body) => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

test('W0 health preserva corpo e status', async () => {
  assert.deepEqual(await request('/api/health'), { status: 200, body: { status: 'ok', db: 'ok' } })
})
test('W0 rota desconhecida preserva mensagem', async () => {
  assert.deepEqual(await request('/api/w0-inexistente'), { status: 404, body: { error: 'not_found', message: 'Rota não encontrada' } })
})
test('W0 JSON inválido preserva mensagem', async () => {
  assert.deepEqual(await request('/api/auth/login', { ...json({}), body: '{' }), { status: 400, body: { error: 'bad_request', message: 'JSON inválido' } })
})
test('W0 as três contas seed entram sem expor tokens no log', async () => {
  for (const [email, password, role] of [
    ['admin@balcao.dev', 'Admin@123', 'admin'],
    ['agente@balcao.dev', 'Agente@123', 'agent'],
    ['cliente@balcao.dev', 'Cliente@123', 'customer'],
  ]) {
    const result = await request('/api/auth/login', json({ email, password }))
    assert.equal(result.status, 200)
    assert.equal(result.body.user.role, role)
    assert.equal(typeof result.body.token, 'string')
  }
})
test('W0 CORS conserva origem original', async () => {
  const response = await fetch(new URL('/api/health', base), { headers: { Origin: 'http://localhost:5173' } })
  assert.equal(response.headers.get('access-control-allow-origin'), 'http://localhost:5173')
})
test('W0 cliente sem arquivo recebe 422 e página inválida usa página 1', async () => {
  const login = await request('/api/auth/login', json({ email: 'cliente@balcao.dev', password: 'Cliente@123' }))
  assert.equal(login.status, 200)
  const headers = { Authorization: `Bearer ${login.body.token}` }
  const list = await request('/api/tickets?page=-2', { headers })
  assert.equal(list.status, 200)
  assert.equal(list.body.page, 1)
  assert.equal(list.body.pageSize, 20)
  assert.ok(list.body.items.length > 0, 'seed deve conter chamados')
  const attachment = await request(`/api/tickets/${list.body.items[0].id}/attachments`, { method: 'POST', headers })
  assert.equal(attachment.status, 422)
  assert.equal(attachment.body.error, 'validation_error')
})
