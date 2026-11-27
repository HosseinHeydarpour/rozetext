'use client'

import { useEffect, useRef, useState } from 'react'
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CardHeader,
  Chip,
  Divider,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import SmartToyRoundedIcon from '@mui/icons-material/SmartToyRounded'
import KeyRoundedIcon from '@mui/icons-material/KeyRounded'
import TerminalRoundedIcon from '@mui/icons-material/TerminalRounded'
import UploadFileRoundedIcon from '@mui/icons-material/UploadFileRounded'
import PlayArrowRoundedIcon from '@mui/icons-material/PlayArrowRounded'
import SendRoundedIcon from '@mui/icons-material/SendRounded'
import StopRoundedIcon from '@mui/icons-material/StopRounded'

interface BotStatus {
  running: boolean
  pid: number | null
  startedAt: string | null
}

interface TelegramResponse {
  tokenSet: boolean
  ownerSet: boolean
  ownerMasked: string | null
  model: string | null
  health: { ok: boolean; username?: string; name?: string; error?: string }
  bot: BotStatus
  skills: { name: string; label: string; summary: string; when: string; steps: string[] }[]
  groups: { id: string; title: string; type: string; seen_at: string }[]
  command: string
}

interface LogEvent {
  at: string
  session: string
  kind: string
  text: string
}

interface LogResponse {
  session: string | null
  running: boolean
  events: LogEvent[]
  updatedAt: string | null
}

const LOG_KINDS: Record<string, { label: string; color: string }> = {
  received: { label: 'پیام', color: 'text.secondary' },
  queued: { label: 'صف', color: 'text.secondary' },
  started: { label: 'شروع', color: 'primary.main' },
  text: { label: 'متن', color: 'text.primary' },
  tool: { label: 'ابزار', color: 'info.main' },
  stdout: { label: 'خروجی', color: 'text.secondary' },
  stderr: { label: 'خطا', color: 'warning.main' },
  error: { label: 'خطا', color: 'error.main' },
  run_error: { label: 'خطا', color: 'error.main' },
  done: { label: 'پایان', color: 'success.main' },
  session: { label: 'سشن', color: 'text.secondary' },
  bot_starting: { label: 'اتصال', color: 'text.secondary' },
  bot_started: { label: 'ربات', color: 'success.main' },
  bot_stopped: { label: 'ربات', color: 'text.disabled' },
}

const logKind = (kind: string) => LOG_KINDS[kind] ?? { label: kind, color: 'text.secondary' }

const clock = (value: string) => {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

export default function TelegramSettingsPage() {
  const [data, setData] = useState<TelegramResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [groupId, setGroupId] = useState('')
  const [caption, setCaption] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [sending, setSending] = useState(false)
  const [notice, setNotice] = useState<{ severity: 'success' | 'error'; message: string } | null>(null)
  const [botBusy, setBotBusy] = useState<'start' | 'stop' | null>(null)
  const [testing, setTesting] = useState(false)
  const [botNotice, setBotNotice] = useState<{ severity: 'success' | 'error'; message: string } | null>(null)
  const [log, setLog] = useState<LogResponse | null>(null)
  const [logError, setLogError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement | null>(null)
  const logRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    fetch('/api/telegram', { cache: 'no-store' })
      .then((response) => response.json())
      .then((body: TelegramResponse) => {
        setData(body)
        setGroupId((current) => current || body.groups[0]?.id || '')
      })
      .catch((cause) => setError(String((cause as Error).message ?? cause)))
  }, [])

  useEffect(() => {
    let active = true
    const load = async () => {
      if (document.visibilityState !== 'visible') return
      try {
        const response = await fetch('/api/telegram/log', { cache: 'no-store' })
        if (!response.ok) throw new Error('دریافت گزارش ناموفق بود.')
        const body = (await response.json()) as LogResponse
        if (active) {
          setLog(body)
          setLogError(null)
        }
      } catch {
        if (active) setLogError('اتصال به گزارش قطع شد؛ دوباره تلاش می‌شود.')
      }
    }
    void load()
    const timer = setInterval(() => void load(), 1500)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [])

  useEffect(() => {
    const element = logRef.current
    if (element) element.scrollTop = element.scrollHeight
  }, [log?.events.length, log?.running])

  const send = async () => {
    setSending(true)
    setNotice(null)
    try {
      const video = file?.type.startsWith('video')
      if (file && file.size > (video ? 45 : 9) * 1024 * 1024) throw new Error(video ? 'ویدیو بزرگ‌تر از ۴۵ مگابایت است.' : 'تصویر بزرگ‌تر از ۹ مگابایت است.')
      const dataUrl = file
        ? await new Promise<string>((resolve, reject) => {
            const reader = new FileReader()
            reader.onload = () => resolve(String(reader.result))
            reader.onerror = () => reject(new Error('خواندن فایل ناموفق بود.'))
            reader.readAsDataURL(file)
          })
        : undefined
      const response = await fetch('/api/telegram/send', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          chatId: groupId,
          caption,
          image: video ? undefined : dataUrl,
          video: video ? dataUrl : undefined,
        }),
      })
      const body = (await response.json()) as { ok?: boolean; error?: string }
      if (!response.ok || !body.ok) throw new Error(body.error ?? 'ارسال ناموفق بود.')
      setNotice({ severity: 'success', message: 'در گروه ارسال شد.' })
    } catch (cause) {
      setNotice({ severity: 'error', message: String((cause as Error).message ?? cause) })
    } finally {
      setSending(false)
    }
  }

  const controlBot = async (action: 'start' | 'stop') => {
    setBotBusy(action)
    setBotNotice(null)
    try {
      const response = await fetch('/api/telegram/bot', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action }),
      })
      const body = (await response.json()) as {
        ok?: boolean
        running?: boolean
        pid?: number | null
        startedAt?: string | null
        error?: string
      }
      if (!response.ok || !body.ok) throw new Error(body.error ?? 'عملیات ناموفق بود.')
      setData((current) =>
        current
          ? {
              ...current,
              bot: { running: Boolean(body.running), pid: body.pid ?? null, startedAt: body.startedAt ?? null },
            }
          : current,
      )
      setBotNotice({ severity: 'success', message: action === 'start' ? 'ربات روشن شد.' : 'ربات خاموش شد.' })
    } catch (cause) {
      setBotNotice({ severity: 'error', message: String((cause as Error).message ?? cause) })
    } finally {
      setBotBusy(null)
    }
  }

  const sendTest = async () => {
    setTesting(true)
    setBotNotice(null)
    try {
      const response = await fetch('/api/telegram/test', { method: 'POST' })
      const body = (await response.json()) as { ok?: boolean; error?: string }
      if (!response.ok || !body.ok) throw new Error(body.error ?? 'ارسال ناموفق بود.')
      setBotNotice({ severity: 'success', message: 'پیام تست به چت مجاز رفت. اگر نرسید، در تلگرام به ربات /start بده.' })
    } catch (cause) {
      setBotNotice({ severity: 'error', message: String((cause as Error).message ?? cause) })
    } finally {
      setTesting(false)
    }
  }

  const running = data?.bot?.running ?? false

  return (
    <Box>
      <Stack spacing={2} sx={{ mb: 3 }}>
        <Box>
          <Typography variant="h4" component="h1" sx={{ fontWeight: 700 }}>
            ربات تلگرام
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            پل بین تلگرام و اسکیل‌های همین پروژه؛ هر دکمه یک اسکیل را در یک نشست OpenCode اجرا می‌کند.
          </Typography>
        </Box>
        {error ? <Alert severity="error">{error}</Alert> : null}
      </Stack>

      <Stack spacing={3}>
        <Card>
          <CardHeader title="وضعیت اتصال" subheader="از روی .env خوانده می‌شود؛ مقدار توکن هرگز نمایش داده نمی‌شود." />
          <CardContent sx={{ pt: 0 }}>
            <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', gap: 1 }}>
              <Chip
                icon={<KeyRoundedIcon />}
                color={data?.tokenSet ? 'success' : 'error'}
                variant={data?.tokenSet ? 'filled' : 'outlined'}
                label={data?.tokenSet ? 'توکن تنظیم شده' : 'توکن تنظیم نشده'}
              />
              <Chip
                icon={<SmartToyRoundedIcon />}
                color={data?.health.ok ? 'success' : 'default'}
                variant="outlined"
                label={data?.health.ok ? `ربات: @${data.health.username}` : 'ربات در دسترس نیست'}
              />
              <Chip icon={<TerminalRoundedIcon />} variant="outlined" label={data?.model ?? 'مدل پیش‌فرض'} />
              {data?.ownerSet ? <Chip variant="outlined" label={`فقط چت ${data.ownerMasked}`} /> : <Chip color="warning" variant="outlined" label="چت مجاز تعیین نشده" />}
            </Stack>

            {data?.health.error ? (
              <Alert severity="warning" sx={{ mt: 2 }}>
                {data.health.error}
              </Alert>
            ) : null}

            <Divider sx={{ my: 2 }} />

            <Typography sx={{ fontSize: 13, fontWeight: 600, mb: 1 }}>اجرا</Typography>
            <Box dir="ltr" sx={{ fontFamily: 'monospace', fontSize: 12, bgcolor: 'action.hover', borderRadius: 1, px: 1.5, py: 1, alignSelf: 'flex-start', display: 'inline-block' }}>
              {data?.command ?? 'npm run bot'}
            </Box>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
              ربات به‌صورت یک پروسهٔ جدا روی همین ماشین اجرا می‌شود. وضعیت بالا فقط اتصال توکن را می‌سنجد؛ روشن و خاموش کردن پروسه در کارت بعدی است.
            </Typography>
          </CardContent>
        </Card>

        <Card>
          <CardHeader title="کنترل ربات" subheader="روشن و خاموش کردن پروسهٔ ربات روی همین ماشین." />
          <CardContent sx={{ pt: 0 }}>
            <Stack spacing={2}>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'center' }, flexWrap: 'wrap' }}>
                <Chip
                  icon={<SmartToyRoundedIcon />}
                  color={running ? 'success' : 'default'}
                  variant={running ? 'filled' : 'outlined'}
                  label={!data ? 'در حال خواندن وضعیت…' : running ? 'روشن' : 'خاموش'}
                  sx={{ alignSelf: { xs: 'flex-start', sm: 'auto' } }}
                />
                {running && data?.bot?.pid ? (
                  <Typography variant="caption" color="text.secondary" dir="ltr">
                    PID {data.bot.pid}
                  </Typography>
                ) : null}
                <Box sx={{ flex: 1 }} />
                <Button
                  variant="contained"
                  startIcon={<PlayArrowRoundedIcon />}
                  onClick={() => void controlBot('start')}
                  disabled={!data?.tokenSet || running || botBusy !== null}
                  sx={{ minHeight: 44 }}
                >
                  {botBusy === 'start' ? 'در حال روشن کردن…' : 'روشن کردن'}
                </Button>
                <Button
                  variant="outlined"
                  color="error"
                  startIcon={<StopRoundedIcon />}
                  onClick={() => void controlBot('stop')}
                  disabled={!running || botBusy !== null}
                  sx={{ minHeight: 44 }}
                >
                  {botBusy === 'stop' ? 'در حال خاموش کردن…' : 'خاموش کردن'}
                </Button>
              </Stack>

              <Divider />

              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'center' }, flexWrap: 'wrap' }}>
                <Button
                  variant="outlined"
                  startIcon={<SendRoundedIcon />}
                  onClick={() => void sendTest()}
                  disabled={!data?.ownerSet || testing || botBusy !== null}
                  sx={{ minHeight: 44 }}
                >
                  {testing ? 'در حال ارسال…' : 'ارسال پیام تست'}
                </Button>
                <Typography variant="caption" color="text.secondary">
                  پیام تست به چت مجاز (TELEGRAM_ALLOWED_CHAT_ID) می‌رود. این پیام فقط توکن و دسترسی را بررسی می‌کند؛ برای تست پاسخ‌دادن، در تلگرام به ربات پیام بده.
                </Typography>
              </Stack>

              {botNotice ? (
                <Alert severity={botNotice.severity} sx={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                  {botNotice.message}
                </Alert>
              ) : null}
            </Stack>
          </CardContent>
        </Card>

        <Card>
          <CardHeader
            title="گزارش زنده"
            subheader="آخرین دستورها و خروجی OpenCode؛ هر ۱.۵ ثانیه تازه می‌شود."
            action={log?.running ? <Chip size="small" color="success" label="در حال اجرا" /> : null}
          />
          <CardContent sx={{ pt: 0 }}>
            <Stack spacing={1.5}>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                <Typography variant="caption" color="text.secondary">
                  سشن
                </Typography>
                <Typography variant="caption" dir="ltr" sx={{ fontFamily: 'monospace', wordBreak: 'break-all', userSelect: 'text' }}>
                  {log?.session ?? '—'}
                </Typography>
              </Stack>

              <Box
                ref={logRef}
                role="log"
                aria-label="گزارش زندهٔ ربات"
                tabIndex={0}
                sx={{
                  height: { xs: 220, sm: 300 },
                  overflowY: 'auto',
                  border: 1,
                  borderColor: 'divider',
                  borderRadius: 1.5,
                  bgcolor: 'action.hover',
                  p: 1.5,
                  '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 2 },
                }}
              >
                {log === null ? (
                  <Typography variant="caption" color="text.secondary">
                    در حال خواندن…
                  </Typography>
                ) : log.events.length === 0 ? (
                  <Typography variant="caption" color="text.secondary">
                    هنوز اجرایی ثبت نشده. یک دستور به ربات بفرست.
                  </Typography>
                ) : (
                  log.events.map((event, index) => {
                    const kind = logKind(event.kind)
                    return (
                      <Box
                        key={`${event.at}-${index}`}
                        dir="ltr"
                        sx={{ display: 'flex', gap: 1, alignItems: 'flex-start', py: 0.25 }}
                      >
                        <Box component="span" sx={{ fontFamily: 'monospace', fontSize: 11, color: 'text.disabled', flexShrink: 0, pt: 0.25 }}>
                          {clock(event.at)}
                        </Box>
                        <Box component="span" sx={{ fontSize: 11, fontWeight: 700, color: kind.color, flexShrink: 0, pt: 0.25 }}>
                          {kind.label}
                        </Box>
                        <Box
                          component="span"
                          dir="auto"
                          sx={{ fontSize: 12, lineHeight: 1.9, whiteSpace: 'pre-wrap', wordBreak: 'break-word', minWidth: 0 }}
                        >
                          {event.text}
                        </Box>
                      </Box>
                    )
                  })
                )}
              </Box>

              {logError ? <Alert severity="warning">{logError}</Alert> : null}
            </Stack>
          </CardContent>
        </Card>

        <Card>
          <CardHeader
            title="ارسال پست به گروه"
            subheader="ربات را در گروه عضو کن، بعد از آن گروه‌ها همین‌جا دیده می‌شوند."
          />
          <CardContent sx={{ pt: 0 }}>
            <Stack spacing={2}>
              {data && data.groups.length === 0 ? (
                <Alert severity="info" icon={false}>
                  هنوز گروهی ثبت نشده. ربات (@{data?.health.username ?? 'rozetext_bot'}) را به گروه اضافه کن، یا در گروه <Box component="span" dir="ltr" sx={{ fontFamily: 'monospace', fontSize: 12 }}>/start</Box> را
                  بفرست؛ بعد این صفحه را دوباره باز کن. شناسهٔ گروه در <Box component="span" dir="ltr" sx={{ fontFamily: 'monospace', fontSize: 12 }}>runtime/telegram-groups.json</Box> ذخیره می‌شود.
                </Alert>
              ) : null}

              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
                <TextField
                  select
                  size="small"
                  label="گروه"
                  value={groupId}
                  onChange={(event) => setGroupId(event.target.value)}
                  sx={{ minWidth: 260 }}
                  disabled={!data?.groups.length}
                >
                  {(data?.groups ?? []).map((group) => (
                    <MenuItem key={group.id} value={group.id}>
                      {group.title || group.id}
                    </MenuItem>
                  ))}
                </TextField>
                <Button size="small" variant="outlined" startIcon={<UploadFileRoundedIcon />} onClick={() => fileRef.current?.click()}>
                  انتخاب فایل
                </Button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/png,image/jpeg,video/mp4"
                  hidden
                  onChange={(event) => {
                    setFile(event.target.files?.[0] ?? null)
                    event.target.value = ''
                  }}
                />
                {file ? <Chip size="small" variant="outlined" label={file.name} onDelete={() => setFile(null)} /> : null}
              </Stack>

              <TextField
                size="small"
                label="کپشن (اختیاری)"
                value={caption}
                onChange={(event) => setCaption(event.target.value)}
                multiline
                minRows={2}
              />

              <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                <Button variant="contained" onClick={() => void send()} disabled={!groupId || sending || (!file && !caption.trim())}>
                  {sending ? 'در حال ارسال…' : 'ارسال به گروه'}
                </Button>
                {notice ? <Alert severity={notice.severity}>{notice.message}</Alert> : null}
              </Stack>

              <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>
                تصویر تا ۹ مگابایت و ویدیو تا ۴۵ مگابایت پذیرفته می‌شود. برای اینکه ربات داخل گروه بتواند پیام بفرستد، باید عضو گروه باشد
                (ادمین لازم نیست، ولی اگر گروه محدود است ادمینش کن).
              </Typography>
            </Stack>
          </CardContent>
        </Card>

        <Card>
          <CardHeader title="اسکیل‌های روی ربات" subheader={`${data?.skills.length ?? 0} دکمه`} />
          <CardContent sx={{ pt: 0 }}>
            <Stack spacing={2}>
              {(data?.skills ?? []).map((skill) => (
                <Box key={skill.name} sx={{ border: 1, borderColor: 'divider', borderRadius: 2, p: 2 }}>
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' } }}>
                    <Typography sx={{ fontSize: 14, fontWeight: 700 }}>{skill.label}</Typography>
                    <Box dir="ltr" sx={{ fontFamily: 'monospace', fontSize: 11, color: 'text.secondary' }}>
                      {skill.name}
                    </Box>
                  </Stack>
                  <Typography sx={{ fontSize: 13, color: 'text.secondary', mt: 1, lineHeight: 1.9 }}>{skill.summary}</Typography>
                  <Typography sx={{ fontSize: 12, color: 'text.secondary', mt: 0.5 }}>کی اجرا شود: {skill.when}</Typography>
                  <Stack component="ol" spacing={0.75} sx={{ mt: 1.5, pr: 2.5, m: 0 }}>
                    {skill.steps.map((step) => (
                      <Typography key={step} component="li" sx={{ fontSize: 12, lineHeight: 1.9, color: 'text.secondary' }}>
                        {step}
                      </Typography>
                    ))}
                  </Stack>
                </Box>
              ))}
              {!data?.skills.length && !error ? (
                <Typography variant="body2" color="text.secondary">
                  فهرست اسکیل‌ها خوانده نشد.
                </Typography>
              ) : null}
            </Stack>
          </CardContent>
        </Card>
      </Stack>
    </Box>
  )
}
