import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { join, isAbsolute } from 'node:path'
import { pathToFileURL } from 'node:url'

let input = ''
for await (const chunk of process.stdin) input += chunk
const settings = JSON.parse(input)
assert.ok(process.env.W2_PLAYWRIGHT_MODULE, 'W2 infrastructure: existing Playwright module is required')
const library = process.env.W2_PLAYWRIGHT_MODULE
const { chromium } = await import(isAbsolute(library) ? pathToFileURL(library).href : library)
let directory = settings.evidenceDirectory
if (process.platform === 'win32' && /^\/mnt\/[a-z]\//i.test(directory)) directory = directory[5].toUpperCase() + ':/' + directory.slice(7)
await mkdir(directory, { recursive: true })
const browser = await chromium.launch({ headless: true, ...(process.env.W2_BROWSER_CHANNEL ? { channel: process.env.W2_BROWSER_CHANNEL } : {}) })
const text = 'W2 isolated browser attachment\n'
try {
  const contexts = [], pages = [], traffic = [[], []]
  for (const [index, meta] of [settings.a, settings.b].entries()) {
    const context = await browser.newContext({ acceptDownloads: true })
    contexts.push(context)
    const page = await context.newPage()
    pages.push(page)
    page.on('response', response => {
      if (new URL(response.url()).pathname.startsWith('/api/')) traffic[index].push({ url: response.url(), status: response.status() })
    })
    await page.goto(`${meta.webUrl}/login`)
    await page.getByLabel('E-mail').fill('cliente@balcao.dev')
    await page.getByLabel('Senha').fill('Cliente@123')
    await page.getByRole('button', { name: 'Entrar', exact: true }).click()
    await page.waitForURL('**/tickets')
  }
  const a = pages[0], b = pages[1]
  await a.goto(`${settings.a.webUrl}/tickets/new`)
  await a.getByLabel('Título').fill('Fatura em dobro, urgente')
  await a.getByLabel('Descrição').fill('Paguei duas vezes a mesma fatura.')
  const startA = Date.now()
  await a.getByRole('button', { name: 'Abrir chamado', exact: true }).click()
  await a.getByText(/Financeiro \/ prioridade Urgente/).waitFor({ timeout: 15000 })
  const triageA = Date.now() - startA
  assert.ok(triageA <= 15000)
  const ticketA = new URL(a.url()).pathname.split('/').at(-1)
  await a.locator('input[type=file]').setInputFiles({ name: 'w2-a.txt', mimeType: 'text/plain', buffer: Buffer.from(text) })
  const uploaded = a.waitForResponse(response => new URL(response.url()).pathname === `/api/tickets/${ticketA}/attachments` && response.request().method() === 'POST')
  await a.getByRole('button', { name: 'Enviar anexo', exact: true }).click()
  const uploadResponse = await uploaded
  assert.equal(uploadResponse.status(), 201)
  const attachment = await uploadResponse.json()
  await a.getByText(/w2-a\.txt/).waitFor()
  const downloaded = a.waitForEvent('download')
  await a.getByRole('button', { name: 'Baixar', exact: true }).first().click()
  const download = await downloaded
  const downloadPath = join(directory, 'download-a.txt')
  await download.saveAs(downloadPath)
  assert.equal(await readFile(downloadPath, 'utf8'), text)
  await a.screenshot({ path: join(directory, 'browser-a.png'), fullPage: true })

  await b.goto(`${settings.b.webUrl}/tickets`)
  assert.equal(await b.getByText('Fatura em dobro, urgente', { exact: true }).count(), 0, 'B must not show the ticket created in A')
  await b.goto(`${settings.b.webUrl}/tickets/new`)
  await b.getByLabel('Título').fill(`Erro no perfil B ${Date.now()}`)
  await b.getByLabel('Descrição').fill('Falha ao salvar os dados do perfil nesta cópia.')
  const startB = Date.now()
  await b.getByRole('button', { name: 'Abrir chamado', exact: true }).click()
  await b.getByText(/prioridade/).first().waitFor({ timeout: 15000 })
  const triageB = Date.now() - startB
  assert.ok(triageB <= 15000)
  const ticketB = new URL(b.url()).pathname.split('/').at(-1)
  const textB = 'W2 isolated browser attachment B\n'
  await b.locator('input[type=file]').setInputFiles({ name: 'w2-b.txt', mimeType: 'text/plain', buffer: Buffer.from(textB) })
  const uploadedB = b.waitForResponse(response => new URL(response.url()).pathname === `/api/tickets/${ticketB}/attachments` && response.request().method() === 'POST')
  await b.getByRole('button', { name: 'Enviar anexo', exact: true }).click()
  const uploadResponseB = await uploadedB
  assert.equal(uploadResponseB.status(), 201)
  const attachmentB = await uploadResponseB.json()
  await b.getByText(/w2-b\.txt/).waitFor()
  const downloadedB = b.waitForEvent('download')
  await b.getByRole('button', { name: 'Baixar', exact: true }).first().click()
  const downloadPathB = join(directory, 'download-b.txt')
  await (await downloadedB).saveAs(downloadPathB)
  assert.equal(await readFile(downloadPathB, 'utf8'), textB)
  await b.screenshot({ path: join(directory, 'browser-b.png'), fullPage: true })
  for (const [index, meta] of [settings.a, settings.b].entries()) {
    assert.ok(traffic[index].length > 0)
    assert.ok(traffic[index].every(item => new URL(item.url).origin === new URL(meta.apiUrl).origin), 'every JSON/upload/download request must use its own public API')
  }
  console.log(JSON.stringify({ ticketA, ticketB, attachment: { id: attachment.id, ticketId: ticketA }, attachmentB: { id: attachmentB.id, ticketId: ticketB }, attachmentText: text, attachmentTextB: textB, triageA, triageB, traffic }))
  for (const context of contexts) await context.close()
} finally { await browser.close() }
