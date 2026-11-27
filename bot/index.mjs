import { execFileSync, spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { serve, tunnel } from './miniapp.mjs'
import { LABELS, SKILLS } from './skills.mjs'

const ROOT = path.resolve(import.meta.dirname, '..')
try {
  process.loadEnvFile(path.join(ROOT, '.env'))
} catch {}

const TOKEN = process.env.TELEGRAM_BOT_TOKEN?.trim()
if (!TOKEN) {
  console.error('TELEGRAM_BOT_TOKEN نیست. در .env اضافه‌اش کن.')
  process.exit(1)
}

let session = process.env.OPENCODE_SESSION?.trim() || 'ses_telegram'
let title = sessionTitle()

const BOT_STATE = path.join(ROOT, 'runtime', 'telegram-bot.json')
const EVENTS_FILE = path.join(ROOT, 'runtime', 'telegram-events.jsonl')
const BOT_STARTED_AT = new Date().toISOString()

function logEvent(kind, text, sessionId = session) {
  try {
    fs.mkdirSync(path.dirname(EVENTS_FILE), { recursive: true })
    try {
      if (fs.statSync(EVENTS_FILE).size > 1024 * 1024) fs.renameSync(EVENTS_FILE, `${EVENTS_FILE}.1`)
    } catch {}
    fs.appendFileSync(
      EVENTS_FILE,
      `${JSON.stringify({ at: new Date().toISOString(), session: sessionId, kind, text: String(text ?? '').slice(0, 800) })}\n`,
    )
  } catch {}
}

function saveBotState() {
  fs.mkdirSync(path.dirname(BOT_STATE), { recursive: true })
  const tmp = `${BOT_STATE}.tmp`
  fs.writeFileSync(tmp, JSON.stringify({ pid: process.pid, started_at: BOT_STARTED_AT }, null, 2))
  fs.renameSync(tmp, BOT_STATE)
}

function clearBotState() {
  logEvent('bot_stopped', 'ربات خاموش شد')
  try {
    const state = JSON.parse(fs.readFileSync(BOT_STATE, 'utf8'))
    if (state.pid === process.pid) fs.rmSync(BOT_STATE, { force: true })
  } catch {}
}

function isBotProcess(pid) {
  try {
    const stdout =
      process.platform === 'win32'
        ? execFileSync('powershell', ['-NoProfile', '-Command', `(Get-CimInstance Win32_Process -Filter 'ProcessId=${pid}').CommandLine`], {
            encoding: 'utf8',
            windowsHide: true,
          })
        : execFileSync('ps', ['-p', String(pid), '-o', 'command='], { encoding: 'utf8' })
    return /bot[\\/]index\.mjs/i.test(stdout)
  } catch {
    return false
  }
}

try {
  const previous = JSON.parse(fs.readFileSync(BOT_STATE, 'utf8'))
  if (previous.pid && previous.pid !== process.pid && isBotProcess(previous.pid)) {
    console.error(`ربات از قبل روشن است (PID ${previous.pid}).`)
    process.exit(1)
  }
} catch {}

saveBotState()
logEvent('bot_starting', 'ربات در حال اتصال', session)
process.on('exit', clearBotState)
process.on('SIGINT', () => process.exit(0))
process.on('SIGTERM', () => process.exit(0))

const API = `https://api.telegram.org/bot${TOKEN}`
const OWNER = process.env.TELEGRAM_ALLOWED_CHAT_ID?.trim() ?? ''
const MODEL = process.env.OPENCODE_MODEL?.trim() || 'opencode-go/deepseek-v4.1-flash'
const TIMEOUT = 15 * 60 * 1000

// groups the bot has been added to, so the dashboard can post into them
const GROUPS_FILE = path.join(ROOT, 'runtime', 'telegram-groups.json')

function loadGroups() {
  try {
    const data = JSON.parse(fs.readFileSync(GROUPS_FILE, 'utf8'))
    return Array.isArray(data.groups) ? data.groups : []
  } catch {
    return []
  }
}

function writeGroups(groups) {
  fs.mkdirSync(path.dirname(GROUPS_FILE), { recursive: true })
  const tmp = `${GROUPS_FILE}.tmp`
  fs.writeFileSync(tmp, JSON.stringify({ groups }, null, 2), 'utf8')
  fs.renameSync(tmp, GROUPS_FILE)
}

function saveGroup(id, title, type) {
  if (!id || !String(id).startsWith('-')) return
  const groups = loadGroups().filter((group) => String(group.id) !== String(id))
  groups.push({ id: String(id), title: title ?? '', type: type ?? 'group', seen_at: new Date().toISOString() })
  writeGroups(groups)
}

function removeGroup(id) {
  if (!id) return
  writeGroups(loadGroups().filter((group) => String(group.id) !== String(id)))
}

function sessionTitle() {
  const now = new Date()
  const pad = (value) => String(value).padStart(2, '0')
  return `Telegram ${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`
}

function findCli() {
  if (process.env.OPENCODE_CLI) return process.env.OPENCODE_CLI
  const base = path.join(process.env.APPDATA ?? '', 'ai.opencode.desktop', 'cli')
  try {
    // shortcut: version dirs sorted as strings, switch to semver compare when versions reach 2.10
    for (const dir of fs.readdirSync(base).sort().reverse()) {
      const exe = path.join(base, dir, 'opencode-cli.exe')
      if (fs.existsSync(exe)) return exe
    }
  } catch {}
  return 'opencode'
}

const CLI = findCli()

function skillNames(dir) {
  try {
    return fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
  } catch {
    return []
  }
}

const present = new Set(skillNames(path.join(ROOT, '.opencode', 'skills')))
const available = SKILLS.filter((skill) => present.has(skill.name))

const INTRO = 'یک اسکیل انتخاب کن، بعد پیامت را بفرست.\nفقط اسکیل‌های rozetext در دسترس‌اند؛ اگر اسکیل نمی‌خواهی، همین‌طوری بنویس.'

function menu() {
  const rows = []
  for (let i = 0; i < available.length; i += 2) {
    rows.push(available.slice(i, i + 2).map((skill) => ({ text: skill.label, callback_data: `sk:${skill.name}` })))
  }
  rows.push([{ text: '🆕 سشن تازه', callback_data: 'new' }])
  return { inline_keyboard: rows }
}

async function tg(method, payload) {
  let response
  try {
    response = await fetch(`${API}/${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(method === 'getUpdates' ? 60000 : 20000),
    })
  } catch (error) {
    const code = error.cause?.code || (error.name === 'TimeoutError' ? 'TIMEOUT' : '') || error.message
    throw new Error(`${method}: ${code}`)
  }
  const data = await response.json()
  if (!data.ok) throw new Error(`${method}: ${data.description}`)
  return data.result
}

function split(text, size = 4000) {
  const parts = []
  let rest = text.trim()
  while (rest.length > size) {
    const cut = rest.lastIndexOf('\n', size)
    const at = cut > 0 ? cut : size
    parts.push(rest.slice(0, at))
    rest = rest.slice(at).trimStart()
  }
  if (rest) parts.push(rest)
  return parts
}

async function say(chat, text) {
  const parts = split(text)
  for (const part of parts.slice(0, 5)) await tg('sendMessage', { chat_id: chat, text: part })
  if (parts.length > 5) await tg('sendMessage', { chat_id: chat, text: 'جواب بلندتر بود؛ ادامه‌اش را در اپ ببین.' })
}

const ANSI_RE = /\u001b\[[0-9;]*m/g
const cleanLine = (line) => line.replace(ANSI_RE, '').trim()

function streamLine(line, runSession) {
  const clean = cleanLine(line)
  if (!clean) return
  if (!clean.startsWith('{')) return logEvent('stdout', clean, runSession)
  try {
    const event = JSON.parse(clean)
    const kind = typeof event.type === 'string' && event.type ? event.type : 'event'
    const text =
      typeof event.part?.text === 'string'
        ? event.part.text
        : typeof event.part?.tool === 'string'
          ? event.part.tool
          : typeof event.message === 'string'
            ? event.message
            : kind
    logEvent(kind, text, runSession)
  } catch {
    logEvent('stdout', clean, runSession)
  }
}

function runOpencode(prompt, runSession, runTitle) {
  return new Promise((resolve, reject) => {
    const child = spawn(
      CLI,
      ['run', '--session', runSession, '--auto', '--model', MODEL, '--format', 'json', '--title', runTitle, prompt],
      { cwd: ROOT, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] },
    )
    let stdout = ''
    let stderr = ''
    let tail = ''
    const timer = setTimeout(() => child.kill(), TIMEOUT)
    timer.unref()

    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdout.on('data', (chunk) => {
      stdout += chunk
      tail += chunk
      const lines = tail.split('\n')
      tail = lines.pop() ?? ''
      for (const line of lines) streamLine(line, runSession)
    })
    child.stderr.on('data', (chunk) => {
      stderr += chunk
      for (const line of chunk.split('\n')) {
        const clean = cleanLine(line)
        if (clean) logEvent('stderr', clean, runSession)
      }
    })
    child.on('error', reject)
    child.on('close', (code) => {
      clearTimeout(timer)
      if (tail.trim()) streamLine(tail, runSession)
      const texts = []
      for (const line of stdout.split('\n')) {
        if (!line.startsWith('{')) continue
        try {
          const event = JSON.parse(line)
          if (event.type === 'text' && event.part?.text) texts.push(event.part.text)
        } catch {}
      }
      if (code === 0) return resolve(texts.join('\n\n') || 'پاسخی برنگشت.')
      const clean = stderr.replace(ANSI_RE, '').trim()
      reject(new Error(clean || `opencode با کد ${code} بست.`))
    })
  })
}

const pending = new Map()
const queue = []
let busy = false

function pump() {
  if (busy) return
  busy = true
  ;(async () => {
    while (queue.length) {
      try {
        await queue.shift()()
      } catch (error) {
        console.error(error)
      }
    }
    busy = false
  })()
}

async function work(chat, prompt) {
  const runSession = session
  const runTitle = title
  logEvent('started', 'شروع اجرا', runSession)
  const started = Date.now()
  let note = null
  let beat = null

  try {
    note = await tg('sendMessage', { chat_id: chat, text: 'در حال اجرا' })
    beat = setInterval(() => {
      const minutes = Math.round((Date.now() - started) / 60000)
      tg('editMessageText', {
        chat_id: chat,
        message_id: note.message_id,
        text: `در حال اجرا، ${minutes} دقیقه`,
      }).catch(() => {})
    }, 120000)
    beat.unref()

    await say(chat, await runOpencode(prompt, runSession, runTitle))
    await tg('deleteMessage', { chat_id: chat, message_id: note.message_id }).catch(() => {})
    logEvent('done', 'اجرا تمام شد', runSession)
  } catch (error) {
    if (note) {
      await tg('editMessageText', {
        chat_id: chat,
        message_id: note.message_id,
        text: `اجرا نشد: ${error.message}`.slice(0, 4000),
      }).catch(() => {})
    }
    logEvent('run_error', error.message, runSession)
  } finally {
    if (beat) clearInterval(beat)
  }
}

async function handle(update) {
  const callback = update.callback_query
  const message = update.message

  // the bot may be added to a group; remember it so the dashboard can post there
  const membership = update.my_chat_member
  if (membership) {
    const chatInfo = membership.chat ?? {}
    const status = membership.new_chat_member?.status ?? ''
    const byOwner = !OWNER || String(membership.from?.id ?? '') === OWNER
    if (byOwner && (chatInfo.type === 'group' || chatInfo.type === 'supergroup')) {
      if (status === 'member' || status === 'administrator') saveGroup(chatInfo.id, chatInfo.title, chatInfo.type)
      else if (status === 'left' || status === 'kicked') removeGroup(chatInfo.id)
    }
    return
  }

  const chat = String(callback?.message?.chat?.id ?? message?.chat?.id ?? '')
  if (!chat) return

  const isGroup = chat.startsWith('-')
  if (isGroup) saveGroup(chat, message?.chat?.title ?? callback?.message?.chat?.title, message?.chat?.type)

  const sender = String(callback?.from?.id ?? message?.from?.id ?? '')
  const answer = (text) =>
    tg('answerCallbackQuery', { callback_query_id: callback.id, text }).catch(() => {})

  // the owner's private chat, or the owner speaking inside a group the bot joined
  if (!OWNER || (chat !== OWNER && sender !== OWNER)) {
    if (callback) return answer('دسترسی نداری')
    // stay quiet in groups; other members should not get a bot reply on every message
    if (!isGroup) return say(chat, `این ربات فقط برای صاحبش کار می‌کند.\nchat id این چت: ${chat}`)
    return
  }

  if (callback) {
    const data = callback.data ?? ''
    if (data === 'new') {
      session = `ses_telegram_${Date.now().toString(36)}`
      title = sessionTitle()
      pending.delete(chat)
      logEvent('session', 'سشن تازه', session)
      return answer('سشن تازه ساخته شد.')
    }
    const skill = data.slice(3)
    const label = LABELS.get(skill)
    if (!label) {
      pending.delete(chat)
      return answer('این اسکیل در دسترس نیست.')
    }
    pending.set(chat, skill)
    return answer(`اسکیل ${label} فعال شد. پیامت را بفرست.`)
  }

  const text = message.text?.trim()
  if (!text) return

  if (text.startsWith('/start') || text.startsWith('/menu')) {
    const payload = text.split(/\s+/)[1] ?? ''
    const skill = payload.startsWith('sk_') ? payload.slice(3) : ''
    if (!skill) return tg('sendMessage', { chat_id: chat, text: INTRO, reply_markup: menu() })
    const label = LABELS.get(skill)
    if (!label) return say(chat, 'این اسکیل در دسترس نیست.')
    pending.set(chat, skill)
    return say(chat, `اسکیل ${label} فعال شد. پیامت را بفرست.`)
  }
  if (text.startsWith('/new')) {
    session = `ses_telegram_${Date.now().toString(36)}`
    title = sessionTitle()
    logEvent('session', 'سشن تازه', session)
    return say(chat, 'سشن تازه ساخته شد.')
  }
  if (text.startsWith('/id')) return say(chat, chat)
  if (text.startsWith('/groups')) {
    const groups = loadGroups()
    if (!groups.length) return say(chat, 'هنوز ربات را به گروهی اضافه نکرده‌ای.')
    return say(chat, ['گروه‌ها:', ...groups.map((group) => `• ${group.title || 'بی‌نام'} — ${group.id}`)].join('\n'))
  }

  if (busy || queue.length) return say(chat, 'در حال اجرای درخواست قبلی‌ام. یکی‌یکی بفرست.')

  const skill = pending.get(chat)
  pending.delete(chat)
  const limit = 'Only use skills whose name starts with "rozetext".'
  const style =
    'Write the answer in Persian, plain text for Telegram: no markdown at all (no tables, no "|", no "**", no "#", no backticks). Short lines, at most 12 lines, "•" for list items. Put the result first, caveats last.'
  const prompt = skill
    ? `${limit} ${style} Follow the "${skill}" skill for this request:\n\n${text}`
    : `${limit} ${style}\n\n${text}`

  logEvent('received', text.slice(0, 300))
  logEvent('queued', skill ? `اسکیل ${skill}` : 'بدون اسکیل')
  queue.push(() => work(chat, prompt))
  pump()
}

async function poll() {
  let offset = 0
  try {
    // keep the newest pending update so a command sent during a restart is not lost
    const seed = await tg('getUpdates', { offset: -1 })
    if (seed.length) offset = seed.at(-1).update_id
  } catch {}

  for (;;) {
    try {
      const updates = await tg('getUpdates', { offset, timeout: 30, allowed_updates: ['message', 'callback_query', 'my_chat_member'] })
      for (const update of updates) {
        offset = update.update_id + 1
        handle(update).catch((error) => console.error(error))
      }
    } catch (error) {
      console.error(error.message)
      await new Promise((resolve) => setTimeout(resolve, 3000))
    }
  }
}

let me
try {
  me = await tg('getMe')
} catch (error) {
  console.error(error)
  logEvent('run_error', `اتصال به تلگرام نشد: ${error.cause?.code || error.message}`, session)
  process.exit(1)
}
logEvent('bot_started', 'ربات وصل شد', session)
console.log(`@${me.username} up, ${available.length} skills, session ${session}`)

if (!OWNER) {
  console.log('TELEGRAM_ALLOWED_CHAT_ID خالی است. /start بفرست تا chat id را ببینی.')
} else {
  const port = Number(process.env.MINIAPP_PORT || 8787)
  try {
    await serve(me.username, port)
    const url = await tunnel(port)
    if (url) {
      await tg('setChatMenuButton', {
        chat_id: OWNER,
        menu_button: { type: 'web_app', text: 'اسکیل‌ها', web_app: { url } },
      })
      console.log(`mini app: ${url}`)
    } else {
      console.log('تونل بالا نیامد. مینی‌اپ خاموش است.')
    }
  } catch (error) {
    console.log(`mini app off: ${error.message}`)
  }
}

poll()
