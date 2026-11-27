'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CardHeader,
  Chip,
  Divider,
  FormControlLabel,
  Grid,
  MenuItem,
  Slider,
  Stack,
  Switch,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material'
import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded'
import GraphicEqRoundedIcon from '@mui/icons-material/GraphicEqRounded'
import UploadFileRoundedIcon from '@mui/icons-material/UploadFileRounded'
import RestartAltRoundedIcon from '@mui/icons-material/RestartAltRounded'
import MovieRoundedIcon from '@mui/icons-material/MovieRounded'
import FolderRoundedIcon from '@mui/icons-material/FolderRounded'
import {
  BACKGROUNDS,
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  COVER_FONT,
  COVER_OFFSET,
  DEFAULT_SAFE_AREA,
  TEXT_ANIMATIONS,
  THEMES,
  drawPost,
  drawSafeArea,
  drawTextAnimation,
  deriveHook,
  renderPostBlob,
  renderTextLayer,
  type CreatorKind,
  type CreatorMode,
  type CreatorSettings,
  type HighlightEffect,
  type SafeArea,
  type TextAnimation,
} from '@/lib/creator'
import { canPickFolder, clearOutputFolder, ensureOutputFolder, getOutputFolderName, pickOutputFolder, saveFile } from '@/lib/output'

const STORAGE_KEY = 'rozetext-creator'

const DEFAULT_BODY = `گاهی دلم برای بچگی‌هام خیلی تنگ میشه...
برای عصرهایی که می‌رفتیم سر کوچه و با بچه‌های همسایه بازی می‌کردیم
نه گوشی بود، نه این‌همه فاصله بین آدم‌ها
حالا که بزرگ شدم، آرزوی همون بچگی رو دارم
*کاش عجله نکنیم*`

const DEFAULT_HOOK = `من منتظر جبران
هیچکس نیستم...`

interface StoredSettings {
  textColor: string
  highlightColor: string
  safeArea: SafeArea
  highlight: HighlightEffect
  align: 'center' | 'right'
  offsetX: number
  textColorCustom: boolean
  highlightColorCustom: boolean
  fitInside: boolean
}

interface CreatorVideo {
  file: string
  label: string
  title: string
  duration: number
  width: number
  height: number
  source_url: string
  author: string
}

export default function CreatorPage() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const fileRef = useRef<HTMLInputElement | null>(null)
  const imageRef = useRef<HTMLImageElement | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const textLayerRef = useRef<HTMLCanvasElement | null>(null)
  const animationStartRef = useRef(0)
  const exportingRef = useRef(false)

  const [settings, setSettings] = useState<CreatorSettings>({
    mode: 'dark',
    kind: 'text',
    align: 'center',
    highlight: 'box',
    fitInside: true,
    body: DEFAULT_BODY,
    hook: DEFAULT_HOOK,
    fontSize: THEMES.dark.fontSize,
    lineHeight: THEMES.dark.lineHeight,
    offsetY: 0,
    offsetX: 0,
    textColor: THEMES.dark.text,
    highlightColor: THEMES.dark.accent,
    safeArea: { ...DEFAULT_SAFE_AREA },
    background: THEMES.dark.background,
    backgroundImage: BACKGROUNDS.dark.text,
    showSafeArea: true,
  })
  const [reel, setReel] = useState<{ url: string; code: string } | null>(null)
  const [buildingClip, setBuildingClip] = useState<'video' | 'audio' | null>(null)
  const [clipNote, setClipNote] = useState<{ severity: 'success' | 'info' | 'error'; message: string } | null>(null)
  const [ready, setReady] = useState(false)
  const [backgroundVersion, setBackgroundVersion] = useState(0)
  const [customColor, setCustomColor] = useState(false)
  const [customHighlight, setCustomHighlight] = useState(false)
  const [outputFolder, setOutputFolder] = useState<string | null>(null)
  const [folderSupported, setFolderSupported] = useState(false)
  const [prefilled, setPrefilled] = useState<{ date: string; shortcode: string; window?: string } | null>(null)
  const [editor, setEditor] = useState<'post' | 'video'>('post')
  const [videos, setVideos] = useState<CreatorVideo[]>([])
  const [videoFile, setVideoFile] = useState('')
  const [animation, setAnimation] = useState<TextAnimation>('fade-up')
  const [clipSeconds, setClipSeconds] = useState(8)
  const [scrim, setScrim] = useState(0.3)
  const [videoReady, setVideoReady] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [videoNote, setVideoNote] = useState<{ severity: 'success' | 'info' | 'error'; message: string } | null>(null)
  const settingsRef = useRef(settings)
  const animationRef = useRef<TextAnimation>('fade-up')
  const scrimRef = useRef(0.3)

  const theme = THEMES[settings.mode]

  // a slot from the schedule screen arrives as ?date=&shortcode= and fills both texts
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const date = params.get('date')
    const shortcode = params.get('shortcode')
    if (!date || !shortcode) return
    fetch(`/api/schedule?from=${date}&days=1`, { cache: 'no-store' })
      .then((response) => response.json())
      .then((body: { days?: { date: string; plan: { slots: { shortcode?: string; content?: string; window?: string }[] } | null }[] }) => {
        const slot = body.days?.[0]?.plan?.slots.find((item) => item.shortcode === shortcode)
        if (!slot?.content) return
        setSettings((current) => ({
          ...current,
          body: slot.content ?? current.body,
          hook: deriveHook(slot.content ?? current.hook),
        }))
        setPrefilled({ date, shortcode, window: slot.window })
      })
      .catch(() => null)
  }, [])

  useEffect(() => {
    setFolderSupported(canPickFolder())
    void getOutputFolderName().then((name) => setOutputFolder(name))
  }, [])

  const removeFolder = async () => {
    await clearOutputFolder()
    setOutputFolder(null)
  }

  // restore the saved creator setup (colour, safe area, effect, alignment) after mount
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY)
      if (!raw) return
      const stored = JSON.parse(raw) as Partial<StoredSettings>
      setSettings((current) => ({
        ...current,
        textColor: stored.textColor ?? current.textColor,
        highlightColor: stored.highlightColor ?? current.highlightColor,
        safeArea: { ...current.safeArea, ...(stored.safeArea ?? {}) },
        highlight: stored.highlight ?? current.highlight,
        fitInside: stored.fitInside ?? current.fitInside,
        align: stored.align ?? current.align,
        offsetX: stored.offsetX ?? current.offsetX,
      }))
      setCustomColor(Boolean(stored.textColorCustom))
      setCustomHighlight(Boolean(stored.highlightColorCustom))
    } catch {
      // a broken saved value should never block the editor
    }
  }, [])

  useEffect(() => {
    const payload: StoredSettings = {
      textColor: settings.textColor,
      highlightColor: settings.highlightColor,
      safeArea: settings.safeArea,
      highlight: settings.highlight,
      align: settings.align,
      offsetX: settings.offsetX,
      textColorCustom: customColor,
      highlightColorCustom: customHighlight,
      fitInside: settings.fitInside,
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload))
  }, [settings.textColor, settings.highlightColor, settings.safeArea, settings.highlight, settings.align, settings.offsetX, customColor, customHighlight])

  useEffect(() => {
    let cancelled = false
    Promise.all([
      document.fonts.load(`700 55px IRLotus`).catch(() => null),
      document.fonts.load(`400 92px IRTitr`).catch(() => null),
    ]).then(() => {
      if (!cancelled) setReady(true)
    })
    fetch('/api/reels', { cache: 'no-store' })
      .then((response) => response.json())
      .then((db) => {
        const items = Object.values(db?.accounts?.[db.active_account]?.items ?? {}) as { url?: string; last_stats?: { views?: number } }[]
        const best = items
          .filter((item) => item.url)
          .sort((a, b) => (b.last_stats?.views ?? 0) - (a.last_stats?.views ?? 0))[0]
        if (best?.url) {
          const code = best.url.match(/reel\/([^/?#]+)/)?.[1] ?? ''
          setReel({ url: best.url, code })
        }
      })
      .catch(() => null)
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (settings.backgroundImage) {
      const image = new Image()
      image.src = settings.backgroundImage
      image.onload = () => {
        imageRef.current = image
        setReady(true)
        setBackgroundVersion((value) => value + 1)
      }
      image.onerror = () => {
        imageRef.current = null
        setReady(true)
        setBackgroundVersion((value) => value + 1)
      }
    } else {
      imageRef.current = null
      setBackgroundVersion((value) => value + 1)
    }
  }, [settings.backgroundImage])

  useEffect(() => {
    settingsRef.current = settings
  }, [settings])

  useEffect(() => {
    animationRef.current = animation
  }, [animation])

  useEffect(() => {
    scrimRef.current = scrim
  }, [scrim])

  useEffect(() => {
    fetch('/creator/videos/manifest.json', { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : { videos: [] }))
      .then((body: { videos?: CreatorVideo[] }) => {
        const list = Array.isArray(body.videos) ? body.videos : []
        setVideos(list)
        setVideoFile((current) => (list.some((video) => video.file === current) ? current : list[0]?.file ?? ''))
      })
      .catch(() => setVideos([]))
  }, [])

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    if (editor !== 'video' || !videoFile) {
      video.pause()
      return
    }
    setVideoReady(false)
    video.load()
    const loaded = () => {
      setVideoReady(true)
      animationStartRef.current = performance.now()
      void video.play().catch(() => {})
    }
    const failed = () => {
      setVideoReady(false)
      setVideoNote({ severity: 'error', message: 'این ویدیو باز نشد؛ فایلش را در پوشهٔ ویدیوها چک کن.' })
    }
    video.addEventListener('loadeddata', loaded, { once: true })
    video.addEventListener('error', failed, { once: true })
    if (video.readyState >= 2) loaded()
    return () => {
      video.removeEventListener('loadeddata', loaded)
      video.removeEventListener('error', failed)
    }
  }, [editor, videoFile])

  useEffect(() => {
    if (editor !== 'video') return
    textLayerRef.current = renderTextLayer(settings)
  }, [editor, settings, ready])

  useEffect(() => {
    if (editor !== 'video' || !videoReady) return
    let frame = 0
    const tick = () => {
      const canvas = canvasRef.current
      const video = videoRef.current
      const context = canvas?.getContext('2d')
      if (canvas && video && context && video.readyState >= 2 && video.videoWidth) {
        const scale = Math.max(CANVAS_WIDTH / video.videoWidth, CANVAS_HEIGHT / video.videoHeight)
        const width = video.videoWidth * scale
        const height = video.videoHeight * scale
        context.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT)
        context.drawImage(video, (CANVAS_WIDTH - width) / 2, (CANVAS_HEIGHT - height) / 2, width, height)
        context.fillStyle = `rgba(0, 0, 0, ${scrimRef.current})`
        context.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT)
        if (textLayerRef.current) {
          const progress = (performance.now() - animationStartRef.current) / 900
          drawTextAnimation(context, textLayerRef.current, animationRef.current, progress)
        }
        if (settingsRef.current.showSafeArea && !exportingRef.current) drawSafeArea(context, settingsRef.current.safeArea)
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [editor, videoReady])

  useEffect(() => {
    if (!canvasRef.current) return
    if (editor === 'video') return
    const context = canvasRef.current.getContext('2d')
    if (!context) return
    if (!ready) return
    drawPost(context, settings, { backgroundImage: imageRef.current })
  }, [settings, ready, backgroundVersion, editor])

  const patch = (values: Partial<CreatorSettings>) => setSettings((current) => ({ ...current, ...values }))

  const switchMode = (mode: CreatorMode) => {
    patch({
      mode,
      fontSize: settings.kind === 'cover' ? COVER_FONT.fontSize : THEMES[mode].fontSize,
      lineHeight: settings.kind === 'cover' ? COVER_FONT.lineHeight : THEMES[mode].lineHeight,
      backgroundImage: BACKGROUNDS[mode][settings.kind],
      textColor: customColor ? settings.textColor : THEMES[mode].text,
      highlightColor: customHighlight ? settings.highlightColor : THEMES[mode].accent,
    })
  }

  const switchKind = (kind: CreatorKind) => {
    patch({
      kind,
      fontSize: kind === 'cover' ? COVER_FONT.fontSize : THEMES[settings.mode].fontSize,
      lineHeight: kind === 'cover' ? COVER_FONT.lineHeight : THEMES[settings.mode].lineHeight,
      offsetY: kind === 'cover' ? COVER_OFFSET : 0,
      backgroundImage: BACKGROUNDS[settings.mode][kind],
    })
  }

  /** One click: current frame as PNG + the reel's audio → MP4 from the server. */
  const buildClip = async (format: 'video' | 'audio') => {
    if (!reel?.url || !canvasRef.current) return
    setBuildingClip(format)
    setClipNote({ severity: 'info', message: format === 'video' ? 'صدا استخراج و کلیپ ساخته می‌شود…' : 'صدا استخراج می‌شود…' })
    try {
      // render a clean frame: the live canvas still carries the safe-area guide
      let frame: Blob | null = null
      let image: string | undefined
      if (format === 'video') {
        const clean = await renderPostBlob({ ...settings, showSafeArea: false })
        frame = clean
        image = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader()
          reader.onload = () => resolve(String(reader.result))
          reader.onerror = () => reject(new Error('خواندن تصویر ناموفق بود'))
          reader.readAsDataURL(clean)
        })
      }
      const response = await fetch('/api/clip', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ url: reel.url, image, format }),
      })
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as { error?: string }
        throw new Error(body.error ?? 'ساخت کلیپ ناموفق بود.')
      }
      const blob = await response.blob()
      const extension = format === 'video' ? 'mp4' : 'm4a'
      const stamp = Date.now()
      const target = await saveFile(blob, `rozetext-${reel.code || 'reel'}-${stamp}.${extension}`)
      // the cover goes out with the clip, as its own PNG
      if (frame) await saveFile(frame, `rozetext-${reel.code || 'reel'}-${stamp}-cover.png`)
      setClipNote({
        severity: 'success',
        message:
          format === 'video'
            ? `کلیپ و کاورش ${target === 'folder' ? 'در پوشهٔ خروجی ذخیره شدند' : 'دانلود شدند'}.`
            : `صدای ریل ${target === 'folder' ? 'در پوشهٔ خروجی ذخیره شد' : 'دانلود شد'}.`,
      })
    } catch (cause) {
      setClipNote({ severity: 'error', message: String((cause as Error).message ?? cause) })
    } finally {
      setBuildingClip(null)
    }
  }

  const download = async () => {
    const source = canvasRef.current
    if (!source) return
    // render a clean frame without the safe-area guide before exporting
    const exportCanvas = document.createElement('canvas')
    exportCanvas.width = CANVAS_WIDTH
    exportCanvas.height = CANVAS_HEIGHT
    const context = exportCanvas.getContext('2d')
    if (!context) return
    drawPost(context, { ...settings, showSafeArea: false }, { backgroundImage: imageRef.current, preview: false })
    const blob = await new Promise<Blob | null>((resolve) => exportCanvas.toBlob(resolve, 'image/png'))
    if (!blob) return
    const target = await saveFile(blob, `rozetext-${settings.mode}-${settings.kind}-${Date.now()}.png`)
    setClipNote({
      severity: 'success',
      message: target === 'folder' ? 'تصویر در پوشهٔ خروجی ذخیره شد.' : 'تصویر دانلود شد.',
    })
  }

  const selectedVideo = videos.find((video) => video.file === videoFile) ?? null
  const selectedAnimation = TEXT_ANIMATIONS.find((item) => item.id === animation)

  const replayVideo = () => {
    animationStartRef.current = performance.now()
    const video = videoRef.current
    if (video) {
      video.currentTime = 0
      void video.play().catch(() => {})
    }
  }

  const exportVideo = async () => {
    const canvas = canvasRef.current
    const video = videoRef.current
    if (!canvas || !video || !videoFile || exporting) return
    setExporting(true)
    setVideoNote({ severity: 'info', message: 'در حال ضبط؛ این تب را نبند.' })
    exportingRef.current = true
    try {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
      video.currentTime = 0
      await video.play().catch(() => {})
      animationStartRef.current = performance.now()
      const stream = canvas.captureStream(30)
      const mime = MediaRecorder.isTypeSupported('video/mp4;codecs=avc1') ? 'video/mp4;codecs=avc1' : 'video/webm;codecs=vp9'
      const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8_000_000 })
      const chunks: BlobPart[] = []
      recorder.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data)
      }
      const stopped = new Promise<void>((resolve) => {
        recorder.onstop = () => resolve()
      })
      recorder.start()
      await new Promise((resolve) => setTimeout(resolve, clipSeconds * 1000))
      recorder.stop()
      await stopped
      stream.getTracks().forEach((track) => track.stop())
      const blob = new Blob(chunks, { type: mime })
      if (!blob.size) throw new Error('خروجی خالی شد؛ دوباره امتحان کن.')
      const extension = mime.includes('mp4') ? 'mp4' : 'webm'
      const target = await saveFile(blob, `rozetext-video-${Date.now()}.${extension}`)
      setVideoNote({
        severity: 'success',
        message:
          target === 'folder'
            ? `ویدیو ${extension.toUpperCase()} در پوشهٔ انتخابی ذخیره شد.`
            : `ویدیو ${extension.toUpperCase()} آماده شد؛ در پنجرهٔ ذخیره، محل را انتخاب کن.`,
      })
    } catch (cause) {
      setVideoNote({ severity: 'error', message: String((cause as Error).message ?? cause) })
    } finally {
      exportingRef.current = false
      setExporting(false)
    }
  }

  const previewScale = 0.36
  const meta = useMemo(
    () => [
      { label: 'فونت متن', value: settings.kind === 'cover' ? COVER_FONT.family : theme.font },
      { label: 'حالت', value: theme.name },
      { label: 'رنگ هایلایت', value: theme.accent },
    ],
    [settings.kind, theme],
  )

  return (
    <Box>
      <Stack spacing={2} sx={{ mb: 3 }}>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ justifyContent: 'space-between', alignItems: { md: 'flex-end' } }}>
          <Box>
            <Typography variant="h4" component="h1" sx={{ fontWeight: 700 }}>
              محتوا ساز
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              پست آمادهٔ اینستاگرام: متن، رنگ و جای‌گذاری؛ در مود ویدیو هم پس‌زمینهٔ خام، انیمیشن متن و خروجی MP4.
            </Typography>
            {prefilled ? (
              <Alert severity="success" icon={false} sx={{ mt: 1.5, py: 0.5 }}>
                متنِ برنامهٔ {prefilled.date} بارگذاری شد؛ کاور و متن آمادهٔ خروجی‌اند.
              </Alert>
            ) : null}
          </Box>
          <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', gap: 1 }}>
            <ToggleButtonGroup
              exclusive
              size="small"
              value={editor}
              onChange={(_, value: 'post' | 'video' | null) => {
                if (!value) return
                setEditor(value)
                if (value === 'video' && settings.kind !== 'cover') switchKind('cover')
              }}
            >
              <ToggleButton value="post" sx={{ px: 2, fontSize: 12 }}>
                پست
              </ToggleButton>
              <ToggleButton value="video" sx={{ px: 2, fontSize: 12 }}>
                ویدیو
              </ToggleButton>
            </ToggleButtonGroup>
            <ToggleButtonGroup exclusive size="small" value={settings.mode} onChange={(_, value: CreatorMode | null) => value && switchMode(value)}>
              <ToggleButton value="light" sx={{ px: 2, fontSize: 12 }}>
                لایت
              </ToggleButton>
              <ToggleButton value="dark" sx={{ px: 2, fontSize: 12 }}>
                دارک
              </ToggleButton>
            </ToggleButtonGroup>
            {editor === 'post' ? (
              <Button size="small" variant="contained" startIcon={<DownloadRoundedIcon />} onClick={download}>
                خروجی PNG
              </Button>
            ) : null}
          </Stack>
        </Stack>
        <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', gap: 1 }}>
          {meta.map((item) => (
            <Chip key={item.label} size="small" variant="outlined" label={`${item.label}: ${item.value}`} />
          ))}
          <Chip size="small" variant="outlined" label={`سایز: ${CANVAS_WIDTH}×${CANVAS_HEIGHT}`} />
        </Stack>
      </Stack>

      <Grid container spacing={3}>
        <Grid size={{ xs: 12, lg: 5 }} sx={{ order: { xs: 2, lg: 1 } }}>
          {editor === 'video' ? (
            <Card sx={{ mb: 3 }}>
              <CardHeader title="ویدیو" subheader="پس‌زمینهٔ خام را انتخاب کن، انیمیشن متن را بگذار و MP4 بگیر." />
              <CardContent sx={{ pt: 0 }}>
                <Stack spacing={2}>
                  {videos.length === 0 ? (
                    <Alert severity="info">
                      هنوز ویدیویی دانلود نشده. مسیر سایت:{' '}
                      <Box component="span" dir="ltr" sx={{ fontFamily: 'monospace', fontSize: 12 }}>
                        runtime/pexels-videos.json
                      </Box>{' '}
                      را آماده کن و{' '}
                      <Box component="span" dir="ltr" sx={{ fontFamily: 'monospace', fontSize: 12 }}>
                        npm run creator:import
                      </Box>{' '}
                      را بزن. اگر{' '}
                      <Box component="span" dir="ltr" sx={{ fontFamily: 'monospace', fontSize: 12 }}>
                        PEXELS_API_KEY
                      </Box>{' '}
                      داری،{' '}
                      <Box component="span" dir="ltr" sx={{ fontFamily: 'monospace', fontSize: 12 }}>
                        npm run creator:videos
                      </Box>{' '}
                      هم هست.
                    </Alert>
                  ) : null}

                  <TextField select size="small" label="ویدیو" value={videoFile} onChange={(event) => setVideoFile(event.target.value)} disabled={!videos.length}>
                    {videos.map((video) => (
                      <MenuItem key={video.file} value={video.file}>
                        {video.label} · {Math.round(video.duration)} ثانیه
                      </MenuItem>
                    ))}
                  </TextField>
                  {selectedVideo ? (
                    <Typography variant="caption" color="text.secondary">
                      {selectedVideo.title} · منبع: Pexels{selectedVideo.author && selectedVideo.author !== 'Pexels' ? ` · ${selectedVideo.author}` : ''}
                    </Typography>
                  ) : null}

                  <TextField
                    select
                    size="small"
                    label="انیمیشن متن"
                    value={animation}
                    onChange={(event) => setAnimation(event.target.value as TextAnimation)}
                    helperText={selectedAnimation?.hint}
                  >
                    {TEXT_ANIMATIONS.map((item) => (
                      <MenuItem key={item.id} value={item.id}>
                        {item.label}
                      </MenuItem>
                    ))}
                  </TextField>

                  <Stack spacing={1}>
                    <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                      <Typography sx={{ fontSize: 13, fontWeight: 600 }}>مدت ویدیو</Typography>
                      <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{clipSeconds} ثانیه</Typography>
                    </Stack>
                    <Slider size="small" min={4} max={15} step={1} value={clipSeconds} onChange={(_, value) => setClipSeconds(value as number)} />
                  </Stack>

                  <Stack spacing={1}>
                    <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                      <Typography sx={{ fontSize: 13, fontWeight: 600 }}>تیرگی روی ویدیو</Typography>
                      <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{Math.round(scrim * 100)}%</Typography>
                    </Stack>
                    <Slider size="small" min={0} max={0.7} step={0.05} value={scrim} onChange={(_, value) => setScrim(value as number)} />
                  </Stack>

                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
                    <Button variant="outlined" startIcon={<RestartAltRoundedIcon />} onClick={replayVideo} disabled={!videoFile || exporting} sx={{ minHeight: 44 }}>
                      پخش دوباره
                    </Button>
                    <Button
                      variant="contained"
                      startIcon={<MovieRoundedIcon />}
                      onClick={() => void exportVideo()}
                      disabled={!videoFile || exporting || !videoReady}
                      sx={{ minHeight: 44 }}
                    >
                      {exporting ? 'در حال ضبط…' : 'خروجی MP4'}
                    </Button>
                  </Stack>

                  {videoNote ? <Alert severity={videoNote.severity}>{videoNote.message}</Alert> : null}
                  <Typography variant="caption" color="text.secondary">
                    خروجی بدون صداست؛ موسیقی را در اینستاگرام اضافه کن. متن فعال همین حالاست؛ برای هوک، «کاور» را انتخاب کن.
                  </Typography>
                </Stack>
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader title="تنظیمات" subheader="تغییرها همان لحظه روی پیش‌نمایش اعمال می‌شود." />
            <CardContent sx={{ pt: 0 }}>
              <Stack spacing={2.5}>
                <ToggleButtonGroup exclusive fullWidth size="small" value={settings.kind} onChange={(_, value: CreatorKind | null) => value && switchKind(value)}>
                  <ToggleButton value="text" sx={{ fontSize: 12 }}>
                    متن تکست‌گرافی
                  </ToggleButton>
                  <ToggleButton value="cover" sx={{ fontSize: 12 }}>
                    کاور
                  </ToggleButton>
                </ToggleButtonGroup>

                <Stack spacing={1}>
                  <Typography sx={{ fontSize: 13, fontWeight: 600 }}>تراز متن</Typography>
                  <ToggleButtonGroup
                    exclusive
                    fullWidth
                    size="small"
                    value={settings.align}
                    onChange={(_, value: 'center' | 'right' | null) => value && patch({ align: value })}
                  >
                    <ToggleButton value="center" sx={{ fontSize: 12 }}>
                      وسط‌چین
                    </ToggleButton>
                    <ToggleButton value="right" sx={{ fontSize: 12 }}>
                      راست‌چین
                    </ToggleButton>
                  </ToggleButtonGroup>
                </Stack>

                <Stack spacing={1}>
                  <Typography sx={{ fontSize: 13, fontWeight: 600 }}>افکت هایلایت</Typography>
                  <ToggleButtonGroup
                    exclusive
                    fullWidth
                    size="small"
                    value={settings.highlight}
                    onChange={(_, value: HighlightEffect | null) => value && patch({ highlight: value })}
                  >
                    <ToggleButton value="box" sx={{ fontSize: 12 }}>
                      باکس رنگی
                    </ToggleButton>
                    <ToggleButton value="text" sx={{ fontSize: 12 }}>
                      فقط رنگ متن
                    </ToggleButton>
                  </ToggleButtonGroup>
                </Stack>

                <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                  <Typography sx={{ fontSize: 13, fontWeight: 600, flexGrow: 1 }}>رنگ هایلایت</Typography>
                  <Box
                    component="input"
                    type="color"
                    value={settings.highlightColor}
                    onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
                      setCustomHighlight(true)
                      patch({ highlightColor: event.target.value })
                    }}
                    sx={{ width: 44, height: 32, p: 0.5, border: 1, borderColor: 'divider', borderRadius: 1, bgcolor: 'background.paper', cursor: 'pointer' }}
                    aria-label="رنگ هایلایت"
                  />
                  <Typography sx={{ fontSize: 12, color: 'text.secondary', direction: 'ltr' }}>{settings.highlightColor}</Typography>
                  <Button
                    size="small"
                    onClick={() => {
                      setCustomHighlight(false)
                      patch({ highlightColor: theme.accent })
                    }}
                    disabled={!customHighlight}
                  >
                    پیش‌فرض
                  </Button>
                </Stack>

                <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                  <Typography sx={{ fontSize: 13, fontWeight: 600, flexGrow: 1 }}>رنگ متن</Typography>
                  <Box
                    component="input"
                    type="color"
                    value={settings.textColor}
                    onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
                      setCustomColor(true)
                      patch({ textColor: event.target.value })
                    }}
                    sx={{ width: 44, height: 32, p: 0.5, border: 1, borderColor: 'divider', borderRadius: 1, bgcolor: 'background.paper', cursor: 'pointer' }}
                    aria-label="رنگ متن"
                  />
                  <Typography sx={{ fontSize: 12, color: 'text.secondary', direction: 'ltr' }}>{settings.textColor}</Typography>
                  <Button
                    size="small"
                    onClick={() => {
                      setCustomColor(false)
                      patch({ textColor: theme.text })
                    }}
                    disabled={!customColor}
                  >
                    پیش‌فرض
                  </Button>
                </Stack>
                <Typography sx={{ fontSize: 11, color: 'text.secondary', mt: -1.5 }}>رنگ انتخابی در همین مرورگر ذخیره می‌شود.</Typography>

                <Stack spacing={1}>
                  <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
                    <Typography sx={{ fontSize: 13, fontWeight: 600 }}>محدودهٔ امن</Typography>
                    <Button
                      size="small"
                      onClick={() => patch({ safeArea: { ...DEFAULT_SAFE_AREA } })}
                      sx={{ fontSize: 11, minWidth: 0 }}
                    >
                      بازنشانی
                    </Button>
                  </Stack>
                  <Grid container spacing={1.5}>
                    {(
                      [
                        ['top', 'بالا'],
                        ['bottom', 'پایین'],
                        ['right', 'راست'],
                        ['left', 'چپ'],
                      ] as [keyof SafeArea, string][]
                    ).map(([edge, label]) => (
                      <Grid key={edge} size={6}>
                        <TextField
                          type="number"
                          size="small"
                          label={label}
                          value={settings.safeArea[edge]}
                          onChange={(event) =>
                            patch({
                              safeArea: { ...settings.safeArea, [edge]: Math.max(0, Math.min(600, Number(event.target.value) || 0)) },
                            })
                          }
                          slotProps={{ htmlInput: { min: 0, max: 600, step: 10 } }}
                        />
                      </Grid>
                    ))}
                  </Grid>
                </Stack>

                {settings.kind === 'cover' ? (
                  <TextField
                    label="متن کاور (هوک ریلز)"
                    value={settings.hook}
                    onChange={(event) => patch({ hook: event.target.value })}
                    multiline
                    minRows={2}
                    helperText="هر خط را با Enter جدا کن؛ کاور با فونت IRTitr رندر می‌شود."
                  />
                ) : (
                  <TextField
                    label="متن پست"
                    value={settings.body}
                    onChange={(event) => patch({ body: event.target.value })}
                    multiline
                    minRows={8}
                    helperText="برای هایلایت، بخش مورد نظر را بین دو ستاره بگذار: *این جمله*"
                    slotProps={{ input: { sx: { lineHeight: 2 } } }}
                  />
                )}

                <Stack spacing={1}>
                  <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                    <Typography sx={{ fontSize: 13, fontWeight: 600 }}>اندازهٔ فونت</Typography>
                    <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{settings.fontSize}px</Typography>
                  </Stack>
                  <Slider size="small" min={32} max={110} step={1} value={settings.fontSize} onChange={(_, value) => patch({ fontSize: value as number })} />
                </Stack>

                <Stack spacing={1}>
                  <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                    <Typography sx={{ fontSize: 13, fontWeight: 600 }}>ارتفاع خط</Typography>
                    <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{settings.lineHeight}px</Typography>
                  </Stack>
                  <Slider size="small" min={60} max={180} step={1} value={settings.lineHeight} onChange={(_, value) => patch({ lineHeight: value as number })} />
                </Stack>

                <Stack spacing={1}>
                  <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                    <Typography sx={{ fontSize: 13, fontWeight: 600 }}>موقعیت عمودی</Typography>
                    <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{settings.offsetY > 0 ? `+${settings.offsetY}` : settings.offsetY}px</Typography>
                  </Stack>
                  <Slider size="small" min={-420} max={420} step={10} value={settings.offsetY} onChange={(_, value) => patch({ offsetY: value as number })} />
                </Stack>

                <Stack spacing={1}>
                  <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                    <Typography sx={{ fontSize: 13, fontWeight: 600 }}>موقعیت افقی</Typography>
                    <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{settings.offsetX > 0 ? `+${settings.offsetX}` : settings.offsetX}px</Typography>
                  </Stack>
                  <Slider size="small" min={-400} max={400} step={10} value={settings.offsetX} onChange={(_, value) => patch({ offsetX: value as number })} />
                  <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>
                    متن هرگز از محدودهٔ امن بیرون نمی‌زند؛ مرزها از پنل بالا قابل تغییرند.
                  </Typography>
                </Stack>

                <FormControlLabel
                  control={<Switch checked={settings.fitInside} onChange={(event) => patch({ fitInside: event.target.checked })} />}
                  label="محدود کردن ارتفاع متن داخل کادر امن"
                />
                <Typography sx={{ fontSize: 11, color: 'text.secondary', mt: -1 }}>
                  اگر متن بلندتر از کادر باشد، اندازهٔ فونت تا جا شدن کوچک می‌شود. با خاموش‌کردنش متن می‌تواند از کادر بیرون بزند.
                </Typography>

                <Divider />

                <Stack spacing={1}>
                  <Typography sx={{ fontSize: 13, fontWeight: 600 }}>مسیر خروجی</Typography>
                  <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
                    <Button
                      size="small"
                      variant="outlined"
                      startIcon={<FolderRoundedIcon />}
                      onClick={async () => {
                        try {
                          const name = await pickOutputFolder()
                          if (name) {
                            setOutputFolder(name)
                            setClipNote({ severity: 'success', message: `خروجی‌ها در پوشهٔ «${name}» ذخیره می‌شوند.` })
                          }
                        } catch {
                          setClipNote({ severity: 'info', message: 'انتخاب پوشه لغو شد.' })
                        }
                      }}
                      disabled={!folderSupported}
                    >
                      انتخاب پوشه
                    </Button>
                    {outputFolder ? <Chip size="small" variant="outlined" label={outputFolder} onDelete={removeFolder} /> : null}
                    {outputFolder ? (
                      <Button
                        size="small"
                        variant="text"
                        onClick={async () => {
                          const name = await ensureOutputFolder()
                          setClipNote(
                            name
                              ? { severity: 'success', message: `دسترسی پوشهٔ «${name}» آماده است.` }
                              : { severity: 'info', message: 'دسترسی پوشه داده نشد؛ فایل‌ها دانلود می‌شوند.' },
                          )
                        }}
                      >
                        فعال‌سازی دسترسی
                      </Button>
                    ) : null}
                  </Stack>
                  <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>
                    {folderSupported
                      ? 'با انتخاب پوشه، PNG و کلیپ مستقیم همان‌جا ذخیره می‌شوند؛ بدون انتخاب، فایل‌ها دانلود می‌شوند.'
                      : 'این مرورگر انتخاب پوشه را پشتیبانی نمی‌کند؛ فایل‌ها دانلود می‌شوند.'}
                  </Typography>
                </Stack>

                {editor === 'post' ? (
                  <>
                    <Divider />

                    <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                      <Button size="small" variant="outlined" startIcon={<UploadFileRoundedIcon />} onClick={() => fileRef.current?.click()}>
                        تصویر پس‌زمینه
                      </Button>
                      <input
                        ref={fileRef}
                        type="file"
                        accept="image/*"
                        hidden
                        onChange={(event) => {
                          const file = event.target.files?.[0]
                          if (!file) return
                          const reader = new FileReader()
                          reader.onload = () => patch({ backgroundImage: String(reader.result) })
                          reader.readAsDataURL(file)
                        }}
                      />
                      <Button
                        size="small"
                        startIcon={<RestartAltRoundedIcon />}
                        onClick={() => patch({ backgroundImage: BACKGROUNDS[settings.mode][settings.kind] })}
                        disabled={!settings.backgroundImage}
                      >
                        حذف تصویر
                      </Button>
                    </Stack>
                  </>
                ) : null}

                <FormControlLabel
                  control={<Switch checked={settings.showSafeArea} onChange={(event) => patch({ showSafeArea: event.target.checked })} />}
                  label="نمایش کادر امن اینستاگرام در پیش‌نمایش"
                />
              </Stack>
            </CardContent>
          </Card>

          <Card sx={{ mt: 3 }}>
            <CardHeader
              title="مدیریت صدای ریلز"
              subheader="صدا از لینک ریل جدا می‌شود و کاور روی آن می‌نشیند؛ خروجی یک MP4 آمادهٔ انتشار است."
            />
            <CardContent sx={{ pt: 0 }}>
              <Stack spacing={2}>
                <TextField
                  label="لینک ریلز"
                  value={reel?.url ?? ''}
                  onChange={(event) => setReel({ url: event.target.value, code: event.target.value.match(/reel\/([^/?#]+)/)?.[1] ?? '' })}
                  helperText={reel ? `کد ریل: ${reel.code} — از دیتابیس تحلیلور` : 'در حال خواندن لینک از دیتابیس…'}
                  slotProps={{ input: { sx: { direction: 'ltr' } } }}
                />
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
                  <Button
                    variant="contained"
                    startIcon={<MovieRoundedIcon />}
                    disabled={!reel?.url || buildingClip !== null}
                    onClick={() => void buildClip('video')}
                  >
                    {buildingClip === 'video' ? 'در حال ساخت کلیپ…' : 'ساخت کلیپ با یک کلیک'}
                  </Button>
                  <Button
                    variant="outlined"
                    startIcon={<GraphicEqRoundedIcon />}
                    disabled={!reel?.url || buildingClip !== null}
                    onClick={() => void buildClip('audio')}
                  >
                    {buildingClip === 'audio' ? 'در حال استخراج…' : 'فقط صدا'}
                  </Button>
                </Stack>
                <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                  کلیپ از کاورِ همین پیش‌نمایش ساخته می‌شود؛ اگر می‌خواهی متن هم روی ویدیو باشد، حالت «متن تکست‌گرافی» را انتخاب کن.
                </Typography>
                {clipNote ? <Alert severity={clipNote.severity}>{clipNote.message}</Alert> : null}
                <Divider />
                <Stack spacing={1.5}>
                  <Typography sx={{ fontSize: 13, fontWeight: 600 }}>متن آماده برای ساخت ویدیو</Typography>
                  <TextField
                    size="small"
                    label="هوک تستی"
                    value={settings.hook}
                    onChange={(event) => patch({ hook: event.target.value })}
                    multiline
                    minRows={1}
                  />
                  <TextField
                    size="small"
                    label="متن تستی"
                    value={settings.body}
                    onChange={(event) => patch({ body: event.target.value })}
                    multiline
                    minRows={3}
                  />
                  <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                    همان متنی که در پیش‌نمایش می‌بینی، روی صدای ریل بالا سوار می‌شود.
                  </Typography>
                </Stack>
              </Stack>
            </CardContent>
          </Card>
        </Grid>

        <Grid
          size={{ xs: 12, lg: 7 }}
          sx={{ order: { xs: 1, lg: 2 }, alignSelf: { lg: 'start' }, position: { lg: 'sticky' }, top: { lg: 96 } }}
        >
          <Card>
            <CardHeader
              title="پیش‌نمایش"
              subheader={`${theme.name} · ${settings.kind === 'cover' ? 'کاور' : 'متن تکست‌گرافی'}${editor === 'video' ? ' · ویدیو' : ''}`}
            />
            <CardContent sx={{ pt: 0, display: 'flex', justifyContent: 'center' }}>
              <video
                ref={videoRef}
                src={videoFile ? `/creator/videos/${videoFile}` : undefined}
                muted
                loop
                playsInline
                style={{ position: 'fixed', width: 2, height: 2, opacity: 0, pointerEvents: 'none', left: -10, top: -10 }}
              />
              <Box
                sx={{
                  width: { xs: '100%', sm: CANVAS_WIDTH * previewScale },
                  maxWidth: CANVAS_WIDTH * previewScale,
                  borderRadius: 2,
                  overflow: 'hidden',
                  lineHeight: 0,
                  boxShadow: '0 12px 32px rgba(0,0,0,0.18)',
                  bgcolor: '#000',
                }}
              >
                <canvas ref={canvasRef} width={CANVAS_WIDTH} height={CANVAS_HEIGHT} style={{ width: '100%', height: 'auto', display: 'block' }} />
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  )
}
