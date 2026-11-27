import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { NextResponse } from 'next/server'
import { ROOT } from '../env'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const EVENTS = path.join(ROOT, 'runtime', 'telegram-events.jsonl')
const STATE = path.join(ROOT, 'runtime', 'telegram-bot.json')
const LIMIT = 80
const TERMINAL = new Set(['done', 'run_error', 'bot_stopped'])

async function botAlive() {
  try {
    const state = JSON.parse(await readFile(STATE, 'utf8')) as { pid?: unknown }
    const pid = Number(state.pid)
    if (!Number.isInteger(pid) || pid <= 0) return false
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

export async function GET() {
  let text = ''
  try {
    text = await readFile(EVENTS, 'utf8')
  } catch {}

  const events = text
    .split(/\r?\n/)
    .filter(Boolean)
    .slice(-LIMIT)
    .map((line) => {
      try {
        const event = JSON.parse(line) as { at?: unknown; session?: unknown; kind?: unknown; text?: unknown }
        return {
          at: String(event.at ?? ''),
          session: String(event.session ?? ''),
          kind: String(event.kind ?? ''),
          text: String(event.text ?? ''),
        }
      } catch {
        return null
      }
    })
    .filter((event): event is { at: string; session: string; kind: string; text: string } => event !== null)

  let active = false
  for (const event of events) {
    if (event.kind === 'started') active = true
    else if (TERMINAL.has(event.kind)) active = false
  }

  const last = events.at(-1) ?? null
  const running = active && (await botAlive())

  return NextResponse.json({
    session: last?.session ?? null,
    running,
    events,
    updatedAt: last?.at ?? null,
  })
}
