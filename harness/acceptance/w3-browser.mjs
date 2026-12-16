import assert from 'node:assert/strict'
import { mkdir, writeFile, readFile } from 'node:fs/promises'
import { join, isAbsolute } from 'node:path'
import { pathToFileURL } from 'node:url'

let input = ''
for await (const chunk of process.stdin) input += chunk
const settings = JSON.parse(input)
assert.ok(process.env.W2_PLAYWRIGHT_MODULE, 'W3 infrastructure: reuse the configured existing Playwright module/browser')
const library = process.env.W2_PLAYWRIGHT_MODULE
const { chromium } = await import(isAbsolute(library) ? pathToFileURL(library).href : library)
let directory = settings.directory
if (process.platform === 'win32' && /^\/mnt\/[a-z]\//i.test(directory)) directory = directory[5].toUpperCase() + ':/' + directory.slice(7)
await mkdir(directory, { recursive: true })
const browser = await chromium.launch({ headless: true, ...(process.env.W2_BROWSER_CHANNEL ? { channel: process.env.W2_BROWSER_CHANNEL } : {}) })
const contexts = [], requests = [[], []], responses = [[], []]
async function login(meta, index, role) {
  const context = await browser.newContext({ acceptDownloads: true }); contexts.push(context)
  const page = await context.newPage()
  page.on('request', request => { if (new URL(request.url()).pathname.startsWith('/api/')) requests[index].push({ method: request.method(), url: request.url() }) })
  page.on('response', response => { if (new URL(response.url()).pathname.startsWith('/api/')) responses[index].push({ status: response.status(), url: response.url() }) })
  const credentials = { customer: ['cliente@balcao.dev', 'Cliente@123'], agent: ['agente@balcao.dev', 'Agente@123'], admin: ['admin@balcao.dev', 'Admin@123'] }[role]
  await page.goto(meta.webUrl + '/login')
  await page.getByLabel('E-mail').fill(credentials[0]); await page.getByLabel('Senha').fill(credentials[1])
  const reply = page.waitForResponse(response => response.url() === meta.apiUrl + '/api/auth/login' && response.request().method() === 'POST')
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  const auth = await (await reply).json()
  assert.equal(auth.user.role, role)
  await page.waitForURL('**/tickets')
  return { page, user: auth.user }
}
async function create(page, meta, title, description, triage) {
  await page.goto(meta.webUrl + '/tickets/new')
  await page.getByLabel('Título').fill(title); await page.getByLabel('Descrição').fill(description)
  const start = Date.now()
  await page.getByRole('button', { name: 'Abrir chamado', exact: true }).click()
  await page.waitForURL(/\/tickets\/[a-f\d-]+$/)
  await page.getByText(triage).waitFor({ timeout: 15000 })
  const elapsed = Date.now() - start
  assert.ok(elapsed <= 15000, 'W3-F01: browser triage must finish within 15 seconds')
  return { id: new URL(page.url()).pathname.split('/').pop(), elapsed }
}
async function attachment(page, name, text) {
  await page.locator('input[type=file]').setInputFiles({ name, mimeType: 'text/plain', buffer: Buffer.from(text) })
  await page.getByRole('button', { name: 'Enviar anexo', exact: true }).click()
  await page.getByText(new RegExp(name.replaceAll('.', '\\.'))).waitFor()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Baixar', exact: true }).last().click()
  const file = join(directory, name)
  await (await download).saveAs(file)
  assert.equal(await readFile(file, 'utf8'), text)
}
const buttons = async (page, assume, resolve, suggest) => {
  for (const [name, count] of [['Assumir', assume], ['Resolver', resolve], ['Sugerir resposta', suggest]]) assert.equal(await page.getByRole('button', { name, exact: true }).count(), count, `W3-F02 ${name} visibility`)
}
try {
  const a = await login(settings.a, 0, 'customer'), b = await login(settings.b, 1, 'customer')
  // Existing fixture data is preserved: a unique title prevents false isolation
  // failures caused by a previous W2 ticket with the normative shared title.
  const titleA = `W3 Fatura em dobro, urgente ${settings.runId}`
  const ticketA = await create(a.page, settings.a, titleA, 'Paguei duas vezes a mesma fatura.', /Financeiro.*Urgente/)
  await buttons(a.page, 0, 0, 0)
  await attachment(a.page, 'w3-a.txt', 'W3 source A attachment\n')
  await b.page.reload()
  assert.equal(await b.page.getByText(titleA, { exact: true }).count(), 0)
  const ticketB = await create(b.page, settings.b, `W3 Erro no perfil ${settings.runId}`, 'Não consigo salvar o perfil.', /Técnico.*Alta/)
  await attachment(b.page, 'w3-b.txt', 'W3 source B attachment\n')
  const agent = await login(settings.a, 0, 'agent')
  await agent.page.goto(`${settings.a.webUrl}/tickets/${ticketA.id}`)
  await agent.page.getByRole('heading', { name: titleA, exact: true }).waitFor()
  await buttons(agent.page, 1, 0, 1)
  await agent.page.getByRole('button', { name: 'Sugerir resposta', exact: true }).click()
  const suggested = `Olá, ${a.user.name}! Recebemos o seu chamado "${titleA}" e a nossa equipe já está analisando.`
  await agent.page.waitForFunction(expected => document.querySelector('textarea')?.value === expected, suggested)
  await agent.page.getByRole('button', { name: 'Assumir', exact: true }).click()
  await agent.page.getByText('Em andamento', { exact: true }).waitFor(); await buttons(agent.page, 1, 1, 1)
  await agent.page.getByRole('button', { name: 'Resolver', exact: true }).click()
  await agent.page.getByText('Resolvido', { exact: true }).waitFor(); await buttons(agent.page, 0, 0, 1)
  await a.page.reload(); await a.page.getByText('Resolvido', { exact: true }).waitFor()
  await a.page.getByLabel('Responder').fill('Reabrir pelo navegador W3')
  await a.page.getByRole('button', { name: 'Enviar resposta', exact: true }).click()
  await a.page.getByText('Aberto', { exact: true }).waitFor(); await buttons(a.page, 0, 0, 0)
  await agent.page.reload(); await agent.page.getByText('Aberto', { exact: true }).waitFor()
  await agent.page.getByRole('button', { name: 'Assumir', exact: true }).click()
  await agent.page.getByText('Em andamento', { exact: true }).waitFor()
  const admin = await login(settings.a, 0, 'admin')
  await admin.page.goto(`${settings.a.webUrl}/tickets/${ticketA.id}`)
  await admin.page.getByText('Em andamento', { exact: true }).waitFor(); await buttons(admin.page, 1, 1, 1)
  await admin.page.getByRole('button', { name: 'Resolver', exact: true }).click()
  await admin.page.getByText('Resolvido', { exact: true }).waitFor()
  await b.page.goto(`${settings.b.webUrl}/tickets/${ticketA.id}`)
  await b.page.getByText('Chamado não encontrado', { exact: true }).waitFor()
  await b.page.evaluate(() => localStorage.setItem('token', 'invalid'))
  const expired = b.page.waitForResponse(response => new URL(response.url()).pathname === '/api/tickets' && response.status() === 401)
  await b.page.goto(settings.b.webUrl + '/tickets')
  await expired
  await b.page.waitForFunction(() => localStorage.getItem('token') === null && localStorage.getItem('user') === null)
  for (const [index, meta] of [settings.a, settings.b].entries()) for (const request of requests[index]) assert.equal(new URL(request.url).origin, meta.apiUrl, 'W3-F01 JSON/upload/download must use their own configured API')
  await a.page.screenshot({ path: join(directory, 'customer-reopened.png'), fullPage: true })
  await admin.page.screenshot({ path: join(directory, 'admin-resolved.png'), fullPage: true })
  console.log(JSON.stringify({ ticketA: ticketA.id, ticketB: ticketB.id, triageA: ticketA.elapsed, triageB: ticketB.elapsed, requests, responses }))
} finally {
  await writeFile(join(directory, 'browser-traffic.json'), JSON.stringify({ requests, responses }, null, 2))
  for (const context of contexts) await context.close()
  await browser.close()
}
