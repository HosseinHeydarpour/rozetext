import { NextResponse } from 'next/server'
import { readEnv, sameOrigin } from '../env'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  if (!sameOrigin(request)) {
    return NextResponse.json({ ok: false, error: 'درخواست از مبدأ نامعتبر.' }, { status: 403 })
  }

  const { env } = await readEnv()
  const token = env.TELEGRAM_BOT_TOKEN?.trim() ?? ''
  const owner = env.TELEGRAM_ALLOWED_CHAT_ID?.trim() ?? ''
  if (!token) return NextResponse.json({ ok: false, error: 'TELEGRAM_BOT_TOKEN تنظیم نشده است.' }, { status: 400 })
  if (!owner) {
    return NextResponse.json({ ok: false, error: 'TELEGRAM_ALLOWED_CHAT_ID تنظیم نشده است.' }, { status: 400 })
  }

  const text = `✅ ربات rozetext وصل است.\n${new Date().toLocaleString('fa-IR')}`

  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: owner, text }),
      signal: AbortSignal.timeout(15000),
    })
    const body = (await response.json()) as {
      ok: boolean
      description?: string
      result?: { message_id?: number }
    }
    if (!body.ok) {
      const error = /chat not found|can't initiate|blocked/i.test(body.description ?? '')
        ? 'اول در تلگرام به ربات /start بده و مطمئن شو بلاکش نکرده‌ای.'
        : body.description ?? 'تلگرام پیام را رد کرد.'
      return NextResponse.json({ ok: false, error }, { status: 400 })
    }
    return NextResponse.json({ ok: true, messageId: body.result?.message_id ?? null })
  } catch (error) {
    return NextResponse.json({ ok: false, error: String((error as Error).message ?? error) }, { status: 500 })
  }
}
