import { readFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
const [role, generation] = process.argv.slice(2)
let config
while (!config) {
  try {
    const candidate = JSON.parse(readFileSync(`/runtime/${role}.json`, 'utf8'))
    if (candidate.generation === generation) config = candidate
  } catch {}
  if (!config) await new Promise(resolve => setTimeout(resolve, 100))
}
const commands = {
  api: ['node', 'node_modules/tsx/dist/cli.mjs', 'src/main.ts'],
  worker: ['node', 'node_modules/tsx/dist/cli.mjs', 'src/jobs/triage-worker.ts'],
  web: ['node', 'node_modules/vite/bin/vite.js', '--host', '0.0.0.0'],
}
if (!commands[role]) throw new Error('Unknown runtime role')
const [command, ...args] = commands[role]
const child = spawn(command, args, { cwd: `/workspace/${role === 'web' ? 'web' : 'api'}`, env: { ...process.env, ...config.env }, stdio: 'inherit' })
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => child.kill(signal))
child.on('error', error => { console.error(error); process.exit(1) })
child.on('exit', (code, signal) => { if (signal) process.kill(process.pid, signal); else process.exit(code ?? 1) })
