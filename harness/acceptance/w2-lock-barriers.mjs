// Engineering-only scheduler: original results/errors are never replaced.
import fs from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import { join } from 'node:path'
const control = process.env.W2_LOCK_CONTROL
const role = process.env.W2_LOCK_ROLE
const lock = process.env.W2_LOCK_PATH
const dead = Number(process.env.W2_LOCK_DEAD_PID)
const originalKill = process.kill.bind(process)
const originalRename = fs.renameSync.bind(fs)
const originalWrite = fs.writeFileSync.bind(fs)
const originalRead = fs.readFileSync.bind(fs)
const exists = fs.existsSync.bind(fs)
const pause = () => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10)
function marker(name, value) {
  const path = join(control, name)
  originalWrite(`${path}.${process.pid}`, JSON.stringify(value))
  originalRename(`${path}.${process.pid}`, path)
}
function wait(name) { while (!exists(join(control, name))) pause() }
let activeChecks = 0
process.kill = (pid, signal) => {
  let result
  try { result = originalKill(pid, signal) }
  catch (error) {
    if (role === 'B' && pid === dead && signal === 0 && error.code === 'ESRCH' && !exists(join(control, 'B-observed-dead'))) {
      marker('B-observed-dead', { pid, code: error.code })
      wait('release-stale-observation')
    }
    throw error
  }
  if (role === 'B' && signal === 0 && exists(join(control, 'A-active'))) {
    const active = JSON.parse(originalRead(join(control, 'A-active'), 'utf8'))
    if (pid === active.pid) {
      activeChecks++
      marker('B-active-checks', { pid, count: activeChecks })
    }
  }
  return result
}
fs.renameSync = (source, destination) => {
  const result = originalRename(source, destination)
  if (destination === join(lock, 'owner.json')) {
    marker(`${role}-active`, { pid: process.pid })
    wait(`release-${role}`)
  }
  return result
}
syncBuiltinESMExports()
