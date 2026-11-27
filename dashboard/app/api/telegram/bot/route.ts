import { NextResponse } from 'next/server'
import { botStatus, startBot, stopBot } from '../bot-process'
import { readEnv, sameOrigin } from '../env'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET() {
  return NextResponse.json(await botStatus())
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) {
    return NextResponse.json({ ok: false, error: 'درخواست از مبدأ نامعتبر.' }, { status: 403 })
  }

  const body = (await request.json().catch(() => ({}))) as { action?: string }
  if (body.action !== 'start' && body.action !== 'stop') {
    return NextResponse.json({ ok: false, error: 'action باید start یا stop باشد.' }, { status: 400 })
  }

  if (body.action === 'start') {
    const { env } = await readEnv()
    if (!env.TELEGRAM_BOT_TOKEN?.trim()) {
      return NextResponse.json({ ok: false, error: 'TELEGRAM_BOT_TOKEN تنظیم نشده است.' }, { status: 400 })
    }
  }

  try {
    const result = body.action === 'start' ? await startBot() : await stopBot()
    return NextResponse.json(result, { status: result.ok ? 200 : 500 })
  } catch (error) {
    return NextResponse.json({ ok: false, error: String((error as Error).message ?? error) }, { status: 500 })
  }
}
