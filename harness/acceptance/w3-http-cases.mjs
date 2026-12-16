import assert from 'node:assert/strict'
import { createHmac, timingSafeEqual, randomUUID, createHash } from 'node:crypto'
import { readFile, unlink, realpath } from 'node:fs/promises'
import { join, basename } from 'node:path'

const ticketKeys = ['id', 'title', 'description', 'status', 'category', 'priority', 'triageStatus', 'customerId', 'assigneeId', 'createdAt', 'updatedAt'].sort()
const attachmentKeys = ['id', 'ticketId', 'uploaderId', 'originalName', 'storedName', 'mimeType', 'sizeBytes', 'createdAt'].sort()
const quote = value => "'" + String(value).replaceAll("'", "''") + "'"
const iso = value => new Date(/[Zz]$|[+-]\d\d:\d\d$/.test(value) ? value : value + 'Z').toISOString()
function dates(record) {
  if (Array.isArray(record)) return record.map(dates)
  if (!record || typeof record !== 'object') return record
  return Object.fromEntries(Object.entries(record).map(([key, value]) => [key, ['createdAt', 'updatedAt'].includes(key) ? iso(value) : dates(value)]))
}
export async function runHttpCases(session) {
  const records = [], headers = {}, statuses = {}
  async function request(name, path, { token, method = 'GET', json, body, contentType, decode = true, authorization } = {}) {
    const sent = { Origin: session.origin }
    if (token) sent.Authorization = `Bearer ${token}`
    if (authorization) sent.Authorization = authorization
    if (json !== undefined) { body = JSON.stringify(json); sent['Content-Type'] = 'application/json' }
    if (contentType) sent['Content-Type'] = contentType
    const response = await fetch(session.apiUrl + path, { method, headers: sent, body, signal: AbortSignal.timeout(15000) })
    const bytes = Buffer.from(await response.arrayBuffer())
    let data
    if (decode) { try { data = JSON.parse(bytes.toString('utf8')) } catch { data = bytes.toString('utf8') } }
    const selected = Object.fromEntries(['content-type', 'content-disposition', 'access-control-allow-origin', 'vary'].map(key => [key, response.headers.get(key)]))
    assert.equal(selected['access-control-allow-origin'], session.origin)
    headers[name] = selected
    statuses[name] = response.status
    // JWT is a live credential, even on a disposable namespace: never persist it.
    const safe = path === '/api/auth/login' && data?.token ? { ...data, token: '<verified JWT in memory>' } : data
    records.push({ name, status: response.status, headers: selected, body: decode ? safe : { sha256: createHash('sha256').update(bytes).digest('hex'), length: bytes.length } })
    return { status: response.status, body: data, headers: selected, bytes }
  }
  const error = (result, status, code, message) => assert.deepEqual({ status: result.status, body: result.body }, { status, body: { error: code, message } })
  const select = async sql => { const text = await session.sql(sql); return text ? dates(JSON.parse(text)) : null }
  const ticket = id => select(`SELECT row_to_json(t) FROM "Ticket" t WHERE id=${quote(id)}`)
  function tokenClaims(token, id, role) {
    const parts = token.split('.')
    assert.equal(parts.length, 3)
    assert.deepEqual(JSON.parse(Buffer.from(parts[0], 'base64url')), { alg: 'HS256', typ: 'JWT' })
    const actual = Buffer.from(parts[2], 'base64url'), expected = createHmac('sha256', session.secret).update(parts.slice(0, 2).join('.')).digest()
    assert.equal(actual.length, expected.length); assert.ok(timingSafeEqual(actual, expected))
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url'))
    assert.equal(payload.sub, id); assert.equal(payload.role, role); assert.equal(payload.exp - payload.iat, 8 * 3600)
    assert.ok(Math.abs(payload.iat - Date.now() / 1000) < 30)
  }
  async function login(name, email, password, role) {
    const result = await request(name, '/api/auth/login', { method: 'POST', json: { email, password } })
    assert.equal(result.status, 200)
    assert.deepEqual(Object.keys(result.body).sort(), ['token', 'user'])
    assert.deepEqual(Object.keys(result.body.user).sort(), ['email', 'id', 'name', 'role'])
    assert.equal(result.body.user.role, role)
    tokenClaims(result.body.token, result.body.user.id, role)
    return { ...result.body.user, token: result.body.token }
  }
  const admin = await login('login-admin', 'admin@balcao.dev', 'Admin@123', 'admin')
  const agent = await login('login-agent', 'agente@balcao.dev', 'Agente@123', 'agent')
  const customer = await login('login-customer', '  CLIENTE@BALCAO.DEV  ', 'Cliente@123', 'customer')
  assert.deepEqual((await request('health', '/api/health')).body, { status: 'ok', db: 'ok' })
  error(await request('unknown-route', '/api/w3-missing'), 404, 'not_found', 'Rota não encontrada')
  error(await request('malformed-json', '/api/auth/login', { method: 'POST', body: '{', contentType: 'application/json' }), 400, 'bad_request', 'JSON inválido')
  error(await request('missing-token', '/api/auth/me'), 401, 'unauthorized', 'Token ausente')
  error(await request('wrong-bearer-case', '/api/auth/me', { authorization: 'bearer invalid' }), 401, 'unauthorized', 'Token ausente')
  error(await request('invalid-token', '/api/auth/me', { token: 'invalid' }), 401, 'unauthorized', 'Token inválido')
  error(await request('stats-customer', '/api/stats', { token: customer.token }), 403, 'forbidden', 'Sem permissão')
  error(await request('stats-agent', '/api/stats', { token: agent.token }), 403, 'forbidden', 'Sem permissão')
  error(await request('register-first-issue', '/api/auth/register', { method: 'POST', json: { name: ' ', email: 'invalid', password: 'x' } }), 422, 'validation_error', 'Nome é obrigatório')
  error(await request('register-email', '/api/auth/register', { method: 'POST', json: { name: 'Nome', email: 'invalid', password: '12345678' } }), 422, 'validation_error', 'E-mail inválido')
  error(await request('register-password', '/api/auth/register', { method: 'POST', json: { name: 'Nome', email: 'w3@invalid.test', password: 'x' } }), 422, 'validation_error', 'A senha precisa ter pelo menos 8 caracteres')
  error(await request('duplicate-email', '/api/auth/register', { method: 'POST', json: { name: 'Nome', email: 'CLIENTE@BALCAO.DEV', password: '12345678' } }), 409, 'email_taken', 'E-mail já cadastrado')
  for (const [name, email, password] of [['bad-password', 'cliente@balcao.dev', 'bad'], ['missing-email', 'missing@w3.test', 'bad']]) error(await request(name, '/api/auth/login', { method: 'POST', json: { email, password } }), 401, 'invalid_credentials', 'E-mail ou senha inválidos')
  const email = `${randomUUID()}@w3.test`, password = 'W3Password@123'
  const registered = await request('register-normalized', '/api/auth/register', { method: 'POST', json: { name: '  Cliente W3  ', email: ` ${email.toUpperCase()} `, password } })
  assert.equal(registered.status, 201)
  assert.deepEqual(registered.body, { id: registered.body.id, name: 'Cliente W3', email, role: 'customer' })
  const other = await login('login-other', email, password, 'customer')
  const me = await request('me-public', '/api/auth/me', { token: other.token })
  assert.deepEqual(me.body, registered.body)
  await session.sql(`DELETE FROM "User" WHERE id=${quote(other.id)}`)
  error(await request('me-removed-user', '/api/auth/me', { token: other.token }), 401, 'unauthorized', 'Usuário não encontrado')
  // Replace the deliberately removed actor with another ordinary customer.
  const otherEmail = `${randomUUID()}@w3.test`
  assert.equal((await request('register-other', '/api/auth/register', { method: 'POST', json: { name: 'Outra pessoa W3', email: otherEmail, password } })).status, 201)
  const stranger = await login('login-stranger', otherEmail, password, 'customer')
  const missing = randomUUID()
  error(await request('create-role-first', '/api/tickets', { token: agent.token, method: 'POST', json: {} }), 403, 'forbidden', 'Só clientes podem abrir chamados')
  error(await request('create-first-issue', '/api/tickets', { token: customer.token, method: 'POST', json: { title: 'x', description: 'x' } }), 422, 'validation_error', 'Título deve ter entre 3 e 120 caracteres')
  error(await request('create-description', '/api/tickets', { token: customer.token, method: 'POST', json: { title: 'Título', description: 'x' } }), 422, 'validation_error', 'Descrição deve ter entre 10 e 5000 caracteres')
  error(await request('create-title-max', '/api/tickets', { token: customer.token, method: 'POST', json: { title: 'x'.repeat(121), description: 'Descrição válida' } }), 422, 'validation_error', 'Título deve ter entre 3 e 120 caracteres')
  error(await request('create-description-max', '/api/tickets', { token: customer.token, method: 'POST', json: { title: 'Título', description: 'x'.repeat(5001) } }), 422, 'validation_error', 'Descrição deve ter entre 10 e 5000 caracteres')
  const created = await request('create-ticket', '/api/tickets', { token: customer.token, method: 'POST', json: { title: '  Contrato W3  ', description: '  Descrição do contrato HTTP W3.  ' } })
  assert.equal(created.status, 201)
  assert.deepEqual(Object.keys(created.body).sort(), ticketKeys)
  const id = created.body.id
  assert.deepEqual(created.body, await ticket(id))
  assert.deepEqual({ title: created.body.title, description: created.body.description, status: created.body.status, category: created.body.category, priority: created.body.priority, triageStatus: created.body.triageStatus, assigneeId: created.body.assigneeId, customerId: created.body.customerId }, { title: 'Contrato W3', description: 'Descrição do contrato HTTP W3.', status: 'open', category: null, priority: null, triageStatus: 'pending', assigneeId: null, customerId: customer.id })
  for (const [name, query, page] of [['negative-page', '?page=-2', 1], ['invalid-page', '?page=oops', 1], ['parsed-page', '?page=2suffix', 2]]) {
    const result = await request(name, '/api/tickets' + query, { token: customer.token })
    const items = await select(`SELECT COALESCE(json_agg(row_to_json(t) ORDER BY t."createdAt" DESC),'[]') FROM (SELECT * FROM "Ticket" WHERE "customerId"=${quote(customer.id)} ORDER BY "createdAt" DESC LIMIT 20 OFFSET ${(page - 1) * 20}) t`)
    const total = Number(await session.sql(`SELECT count(*) FROM "Ticket" WHERE "customerId"=${quote(customer.id)}`))
    assert.deepEqual(result.body, { items, page, pageSize: 20, total })
  }
  error(await request('invalid-status', '/api/tickets?status=invalid', { token: customer.token }), 422, 'validation_error', 'Status inválido')
  assert.deepEqual((await request('other-customer-list', '/api/tickets', { token: stranger.token })).body, { items: [], page: 1, pageSize: 20, total: 0 })
  error(await request('other-customer-ticket', `/api/tickets/${id}`, { token: stranger.token }), 404, 'not_found', 'Chamado não encontrado')
  error(await request('missing-ticket', `/api/tickets/${missing}`, { token: customer.token }), 404, 'not_found', 'Chamado não encontrado')
  error(await request('non-uuid-ticket', '/api/tickets/not-a-uuid', { token: customer.token }), 404, 'not_found', 'Chamado não encontrado')
  error(await request('reply-access-first', `/api/tickets/${id}/replies`, { token: stranger.token, method: 'POST', json: { body: '' } }), 404, 'not_found', 'Chamado não encontrado')
  error(await request('empty-reply', `/api/tickets/${id}/replies`, { token: customer.token, method: 'POST', json: { body: '' } }), 422, 'validation_error', 'A resposta não pode ser vazia')
  error(await request('reply-max', `/api/tickets/${id}/replies`, { token: customer.token, method: 'POST', json: { body: 'x'.repeat(5001) } }), 422, 'validation_error', 'A resposta pode ter no máximo 5000 caracteres')
  error(await request('assign-role-first', `/api/tickets/${missing}/assign`, { token: customer.token, method: 'POST' }), 403, 'forbidden', 'Só atendentes e admins assumem chamados')
  error(await request('resolve-role-first', `/api/tickets/${missing}/resolve`, { token: customer.token, method: 'POST' }), 403, 'forbidden', 'Só atendentes e admins resolvem chamados')
  error(await request('resolve-assignee-first', `/api/tickets/${id}/resolve`, { token: agent.token, method: 'POST' }), 403, 'forbidden', 'Só quem assumiu o chamado pode resolver')
  error(await request('resolve-state-admin', `/api/tickets/${id}/resolve`, { token: admin.token, method: 'POST' }), 409, 'invalid_transition', 'Só chamado em andamento pode ser resolvido')
  for (const [name, actor] of [['assign-agent', agent], ['reassign-admin', admin]]) {
    const result = await request(name, `/api/tickets/${id}/assign`, { token: actor.token, method: 'POST' })
    assert.equal(result.status, 200); assert.deepEqual(result.body, await ticket(id)); assert.equal(result.body.status, 'in_progress'); assert.equal(result.body.assigneeId, actor.id)
  }
  const resolved = await request('resolve-admin', `/api/tickets/${id}/resolve`, { token: admin.token, method: 'POST' })
  assert.deepEqual(resolved.body, await ticket(id)); assert.equal(resolved.body.status, 'resolved')
  error(await request('assign-resolved', `/api/tickets/${id}/assign`, { token: agent.token, method: 'POST' }), 409, 'invalid_transition', 'Chamado resolvido não pode ser assumido')
  for (const [name, actor, body] of [['staff-reply', agent, 'Resposta staff'], ['customer-reply', customer, 'Reabrir chamado']]) {
    const previous = await ticket(id)
    const result = await request(name, `/api/tickets/${id}/replies`, { token: actor.token, method: 'POST', json: { body: `  ${body}  ` } })
    assert.equal(result.status, 201)
    const expected = await select(`SELECT row_to_json(r) FROM (SELECT r.*,json_build_object('id',u.id,'name',u.name,'role',u.role) author FROM "Reply" r JOIN "User" u ON u.id=r."authorId" WHERE r.id=${quote(result.body.id)}) r`)
    assert.deepEqual(result.body, expected); assert.equal(result.body.body, body)
    const after = await ticket(id)
    assert.equal(after.assigneeId, previous.assigneeId)
    assert.equal(after.status, actor.role === 'customer' ? 'open' : 'resolved')
    if (actor.role !== 'customer') assert.deepEqual(after, previous)
  }
  error(await request('suggest-role-first', `/api/tickets/${missing}/suggest-reply`, { token: customer.token, method: 'POST' }), 403, 'forbidden', 'Só atendentes e admins podem pedir sugestão')
  const suggestion = await request('suggest-fake', `/api/tickets/${id}/suggest-reply`, { token: agent.token, method: 'POST' })
  assert.deepEqual(suggestion.body, { suggestion: 'Olá, Carlos Cliente! Recebemos o seu chamado "Contrato W3" e a nossa equipe já está analisando.' })
  error(await request('missing-upload', `/api/tickets/${id}/attachments`, { token: customer.token, method: 'POST' }), 422, 'validation_error', 'Envie o arquivo no campo file')
  error(await request('upload-access-first', `/api/tickets/${id}/attachments`, { token: stranger.token, method: 'POST' }), 404, 'not_found', 'Chamado não encontrado')
  async function upload(name, bytes, mime, filename, field = 'file') {
    // Fixed, valid wire bytes make Unicode/quoted-name characterization
    // independent of host undici/FormData serialization versions.
    const escaped = filename.replaceAll('\\', '\\\\').replaceAll('"', '\\"')
    const boundary = 'w3-contract-boundary'
    const body = Buffer.concat([Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${field}"; filename="${escaped}"\r\nContent-Type: ${mime}\r\n\r\n`), bytes, Buffer.from(`\r\n--${boundary}--\r\n`)])
    return request(name, `/api/tickets/${id}/attachments`, { token: customer.token, method: 'POST', body, contentType: `multipart/form-data; boundary=${boundary}` })
  }
  error(await upload('unsupported-mime', Buffer.from('x'), 'image/gif', 'a.gif'), 415, 'unsupported_type', 'Tipo de arquivo não suportado')
  error(await upload('size-before-mime', Buffer.alloc(5 * 1024 * 1024 + 1), 'image/gif', 'a.gif'), 413, 'file_too_large', 'O arquivo pode ter no máximo 5 MB')
  error(await upload('wrong-multipart-field', Buffer.from('x'), 'text/plain', 'a.txt', 'wrong'), 422, 'validation_error', 'Unexpected file field')
  for (const [mime, extension] of [['image/png', 'png'], ['image/jpeg', 'jpg'], ['application/pdf', 'pdf']]) {
    const payload = Buffer.from(`W3 declared MIME ${mime}`)
    const accepted = await upload(`allowed-${extension}`, payload, mime, `allowed.${extension}`)
    assert.equal(accepted.status, 201); assert.equal(accepted.body.mimeType, mime)
    assert.deepEqual(accepted.body, await select(`SELECT row_to_json(a) FROM "Attachment" a WHERE id=${quote(accepted.body.id)}`))
    const download = await request(`allowed-${extension}-download`, `/api/attachments/${accepted.body.id}/download`, { token: customer.token, decode: false })
    assert.equal(download.status, 200); assert.deepEqual(download.bytes, payload)
    assert.equal(download.headers['content-type'].split(';')[0], mime)
  }
  const boundary = await upload('inclusive-size', Buffer.alloc(5 * 1024 * 1024, 65), 'text/plain', 'boundary.txt')
  assert.equal(boundary.status, 201); assert.equal(boundary.body.sizeBytes, 5 * 1024 * 1024)
  const bytes = Buffer.from('Contrato W3: bytes preservados\n')
  const uploaded = await upload('unicode-upload', bytes, 'text/plain', 'ação "W3".txt')
  assert.equal(uploaded.status, 201); assert.deepEqual(Object.keys(uploaded.body).sort(), attachmentKeys)
  const attachment = uploaded.body
  assert.deepEqual(attachment, await select(`SELECT row_to_json(a) FROM "Attachment" a WHERE id=${quote(attachment.id)}`))
  assert.equal(attachment.ticketId, id); assert.equal(attachment.uploaderId, customer.id); assert.equal(attachment.mimeType, 'text/plain'); assert.equal(attachment.sizeBytes, bytes.length)
  assert.match(attachment.storedName, /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}\.txt$/)
  const detail = await request('details-complete', `/api/tickets/${id}`, { token: customer.token })
  const replies = await select(`SELECT COALESCE(json_agg(row_to_json(r) ORDER BY r."createdAt"),'[]') FROM (SELECT r.*,json_build_object('id',u.id,'name',u.name,'role',u.role) author FROM "Reply" r JOIN "User" u ON u.id=r."authorId" WHERE r."ticketId"=${quote(id)}) r`)
  const attachments = await select(`SELECT COALESCE(json_agg(row_to_json(a) ORDER BY a."createdAt"),'[]') FROM "Attachment" a WHERE a."ticketId"=${quote(id)}`)
  assert.deepEqual(detail.body, { ...await ticket(id), replies, attachments })
  const downloaded = await request('unicode-download', `/api/attachments/${attachment.id}/download`, { token: customer.token, decode: false })
  assert.equal(downloaded.status, 200); assert.deepEqual(downloaded.bytes, bytes)
  const ascii = attachment.originalName.replace(/[^\x20-\x7e]/g, '_').replaceAll('"', '')
  assert.equal(downloaded.headers['content-disposition'], `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(attachment.originalName)}`)
  error(await request('other-customer-download', `/api/attachments/${attachment.id}/download`, { token: stranger.token }), 404, 'not_found', 'Anexo não encontrado')
  error(await request('missing-download-record', `/api/attachments/${missing}/download`, { token: customer.token }), 404, 'not_found', 'Anexo não encontrado')
  // A real lookup failure after attachment lookup must retain the legacy 404.
  await session.sql('ALTER TABLE "Ticket" RENAME TO "W3_Hidden_Ticket"')
  try { error(await request('download-lookup-error-masked', `/api/attachments/${attachment.id}/download`, { token: customer.token }), 404, 'not_found', 'Anexo não encontrado') }
  finally { await session.sql('ALTER TABLE "W3_Hidden_Ticket" RENAME TO "Ticket"') }
  const maps = { byStatus: { open: 0, in_progress: 0, resolved: 0 }, byCategory: { billing: 0, technical: 0, account: 0, other: 0, untriaged: 0 }, byPriority: { low: 0, medium: 0, high: 0, urgent: 0, untriaged: 0 } }
  const rows = await select('SELECT COALESCE(json_agg(row_to_json(t)),\'[]\') FROM "Ticket" t')
  for (const row of rows) { maps.byStatus[row.status]++; maps.byCategory[row.category || 'untriaged']++; maps.byPriority[row.priority || 'untriaged']++ }
  assert.deepEqual((await request('stats-all-keys', '/api/stats', { token: admin.token })).body, maps)
  assert.equal(maps.byCategory.billing, 0); assert.equal(maps.byCategory.other, 0); assert.ok(maps.byCategory.untriaged > 0)
  await session.dbOnline(false)
  try {
    error(await request('health-db-unavailable', '/api/health'), 503, 'db_unavailable', 'Banco de dados não responde')
    error(await request('stats-controlled-500', '/api/stats', { token: admin.token }), 500, 'internal_error', 'Erro interno')
  } finally { await session.dbOnline(true) }
  const file = join(session.uploads, attachment.storedName)
  assert.equal(basename(attachment.storedName), attachment.storedName)
  assert.ok((await realpath(file)).startsWith(await realpath(session.uploads) + '/'))
  assert.deepEqual(await readFile(file), bytes)
  await unlink(file)
  const missingPhysical = await request('missing-physical-file', `/api/attachments/${attachment.id}/download`, { token: customer.token })
  for (const name of ['health', 'me-public', 'negative-page', 'invalid-page', 'parsed-page', 'other-customer-list', 'assign-agent', 'reassign-admin', 'resolve-admin', 'suggest-fake', 'details-complete', 'stats-all-keys', 'unicode-download', 'allowed-png-download', 'allowed-jpg-download', 'allowed-pdf-download']) assert.equal(statuses[name], 200, `W3-C01: ${name} preserves literal HTTP 200`)
  // Record, do not invent, the unobserved legacy behavior. It becomes immutable
  // only after independent review of this actual baseline response.
  return { records, contract: { statuses, headers, uploadedOriginalName: attachment.originalName, missingPhysical: { status: missingPhysical.status, body: missingPhysical.body, headers: missingPhysical.headers } } }
}
