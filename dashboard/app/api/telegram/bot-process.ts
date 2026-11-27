import { execFile, spawn } from 'node:child_process'
import { mkdir, open, readFile, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { promisify } from 'node:util'
import { ROOT } from './env'

const execFileAsync = promisify(execFile)
const RUNTIME = path.join(ROOT, 'runtime')
const STATE = path.join(RUNTIME, 'telegram-bot.json')
const LOG = path.join(RUNTIME, 'telegram-bot.log')

export interface BotStatus {
  running: boolean
  pid: number | null
  startedAt: string | null
}

export interface BotResult extends BotStatus {
  ok: boolean
  error?: string
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

async function readState() {
  try {
    const state = JSON.parse(await readFile(STATE, 'utf8')) as { pid?: unknown; started_at?: unknown }
    const pid = Number(state.pid)
    if (!Number.isInteger(pid) || pid <= 0) return null
    return { pid, started_at: typeof state.started_at === 'string' ? state.started_at : '' }
  } catch {
    return null
  }
}

function alive(pid: number) {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM'
  }
}

async function isBotProcess(pid: number) {
  try {
    const result =
      process.platform === 'win32'
        ? await execFileAsync('powershell', ['-NoProfile', '-Command', `(Get-CimInstance Win32_Process -Filter 'ProcessId=${pid}').CommandLine`], {
            windowsHide: true,
          })
        : await execFileAsync('ps', ['-p', String(pid), '-o', 'command='])
    return /bot[\\/]index\.mjs/i.test(String((result as { stdout: string }).stdout))
  } catch {
    return false
  }
}

async function writeState(pid: number, startedAt: string) {
  await mkdir(RUNTIME, { recursive: true })
  const tmp = `${STATE}.tmp`
  await writeFile(tmp, JSON.stringify({ pid, started_at: startedAt }, null, 2))
  await rename(tmp, STATE)
}

export async function botStatus(): Promise<BotStatus> {
  const state = await readState()
  if (state && alive(state.pid) && (await isBotProcess(state.pid))) {
    return { running: true, pid: state.pid, startedAt: state.started_at || null }
  }
  return { running: false, pid: null, startedAt: null }
}

async function logTail() {
  try {
    const text = await readFile(LOG, 'utf8')
    return text.trim().split(/\r?\n/).slice(-6).join('\n').slice(-1200)
  } catch {
    return ''
  }
}

async function doStart(): Promise<BotResult> {
  const current = await botStatus()
  if (current.running) return { ok: true, ...current }

  await mkdir(RUNTIME, { recursive: true })
  await writeFile(LOG, '')
  const log = await open(LOG, 'a')
  const child = spawn(process.execPath, [path.join(ROOT, 'bot', 'index.mjs')], {
    cwd: ROOT,
    detached: true,
    windowsHide: true,
    stdio: ['ignore', log.fd, log.fd],
  })
  child.unref()
  await log.close()

  const pid = child.pid
  if (!pid) return { ok: false, running: false, pid: null, startedAt: null, error: 'پروسهٔ ربات بالا نیامد.' }

  const startedAt = new Date().toISOString()
  for (let attempt = 0; attempt < 30; attempt += 1) {
    if (child.exitCode !== null) break
    const state = await readState()
    if (state?.pid === pid) return { ok: true, running: true, pid, startedAt: state.started_at || startedAt }
    await sleep(100)
  }

  if (child.exitCode !== null || !alive(pid)) {
    const tail = await logTail()
    await rm(STATE, { force: true })
    return {
      ok: false,
      running: false,
      pid: null,
      startedAt: null,
      error: tail || 'ربات بالا نیامد. وضعیت را در runtime/telegram-bot.log ببین.',
    }
  }

  // The process is alive but wrote no state in three seconds; record its pid so the page can see it.
  await writeState(pid, startedAt)
  return { ok: true, running: true, pid, startedAt }
}

async function doStop(): Promise<BotResult> {
  const current = await botStatus()
  if (!current.running || !current.pid) {
    await rm(STATE, { force: true })
    return { ok: true, running: false, pid: null, startedAt: null }
  }

  try {
    if (process.platform === 'win32') {
      await execFileAsync('taskkill', ['/PID', String(current.pid), '/T', '/F'])
    } else {
      process.kill(current.pid, 'SIGTERM')
    }
  } catch {}

  await sleep(500)
  if (alive(current.pid)) {
    try {
      process.kill(current.pid, 'SIGKILL')
    } catch {}
    await sleep(300)
  }
  await rm(STATE, { force: true })
  return { ok: true, running: false, pid: null, startedAt: null }
}

let lock: Promise<unknown> = Promise.resolve()
function serialize<T>(task: () => Promise<T>): Promise<T> {
  const next = lock.then(task, task)
  lock = next.catch(() => {})
  return next
}

export const startBot = () => serialize(doStart)
export const stopBot = () => serialize(doStop)
