import assert from 'node:assert/strict'

// Unit boundary only: keep the real SDK/adapter, replace its external network.
// No application HTTP/DB/browser characterization is replaced by this probe.
process.env.AI_MODE = 'openai'
process.env.OPENAI_API_KEY = 'w3-offline-fixture'
delete process.env.OPENAI_BASE_URL
const calls = []
let content = null
globalThis.fetch = async (input, init) => {
  const request = new Request(input, init)
  assert.equal(request.url, 'https://api.openai.com/v1/chat/completions', 'W3-AI01: unexpected external request is forbidden')
  assert.equal(request.method, 'POST')
  calls.push(await request.json())
  return new Response(JSON.stringify({ id: 'w3-offline', object: 'chat.completion', model: 'gpt-4o-mini', choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } })
}
const imported = await import('../../api/src/integrations/ai-client.ts')
const provider = imported.suggestReply || imported.default?.suggestReply
assert.equal(typeof provider, 'function')
const input = { customerName: 'Maria', title: 'Erro no login', description: 'Não consigo entrar no sistema.' }
assert.equal(await provider(input), null, 'W3-AI01: preserve nullable content returned by the original HTTP real branch')
content = '  Resposta preservada\n'
assert.equal(await provider(input), content)
assert.equal(calls.length, 2)
for (const call of calls) assert.deepEqual(call, {
  model: 'gpt-4o-mini',
  messages: [
    { role: 'system', content: 'Você é um atendente de suporte. Escreva uma resposta curta e educada, em português, para o chamado.' },
    { role: 'user', content: 'Cliente: Maria\nTítulo: Erro no login\n\nNão consigo entrar no sistema.' },
  ],
})
console.log('W3-AI01: real SDK payload/null contract preserved with zero external network calls')
