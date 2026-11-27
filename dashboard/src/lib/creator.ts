export const CANVAS_WIDTH = 1080
export const CANVAS_HEIGHT = 1920

export interface SafeArea {
  top: number
  bottom: number
  right: number
  left: number
}

/**
 * Instagram reels safe area on a 1080x1920 frame: the header eats the top, the caption
 * and the action rail eat the bottom, and the like/comment/share buttons sit on the right.
 * Every edge is editable in the creator.
 */
export const DEFAULT_SAFE_AREA: SafeArea = { top: 260, bottom: 340, right: 160, left: 60 }

export type CreatorMode = 'dark' | 'light'
export type CreatorKind = 'cover' | 'text'
export type HighlightEffect = 'box' | 'text'

export interface CreatorTheme {
  name: string
  text: string
  textOpacity: number
  coverText: string
  coverTextOpacity: number
  accent: string
  highlightText: string
  onAccent: string
  font: string
  weight: number
  fontSize: number
  lineHeight: number
  background: string
}

/** Values taken from the "Dark/Light - Post" frames of the Rozetext Figma file. */
export const THEMES: Record<CreatorMode, CreatorTheme> = {
  light: {
    name: 'لایت',
    text: '#292929',
    textOpacity: 0.9,
    coverText: '#181818',
    coverTextOpacity: 0.8,
    accent: '#8B2635',
    highlightText: '#8B2635',
    onAccent: '#FFFFFF',
    font: 'IRLotus',
    weight: 700,
    fontSize: 55,
    lineHeight: 92,
    background: '#F3EDE2',
  },
  dark: {
    name: 'دارک',
    text: '#F4C466',
    textOpacity: 0.95,
    coverText: '#FFF7EE',
    coverTextOpacity: 0.95,
    accent: '#F4C466',
    highlightText: '#FFF3D6',
    onAccent: '#1B1B1B',
    font: 'IRLotus',
    weight: 700,
    fontSize: 55,
    lineHeight: 92,
    background: '#141414',
  },
}

/** Background art exported from the same Figma frames, one per mode and kind. */
export const BACKGROUNDS: Record<CreatorMode, Record<CreatorKind, string>> = {
  light: { cover: '/creator/light-cover.png', text: '/creator/light-text.png' },
  dark: { cover: '/creator/dark-cover.png', text: '/creator/dark-text.png' },
}

export const COVER_OFFSET = -170

export const COVER_FONT = { family: 'IRTitr', weight: 400, fontSize: 92, lineHeight: 150 }

export interface CreatorSettings {
  mode: CreatorMode
  kind: CreatorKind
  align: 'center' | 'right'
  highlight: HighlightEffect
  fitInside: boolean
  body: string
  hook: string
  fontSize: number
  lineHeight: number
  offsetY: number
  offsetX: number
  textColor: string
  highlightColor: string
  safeArea: SafeArea
  background: string
  backgroundImage: string | null
  showSafeArea: boolean
}

interface Row {
  text: string
  ranges: { start: number; end: number }[]
}

/** `*word*` marks a highlighted run; the markers are not drawn. */
function parseLine(line: string) {
  let text = ''
  const ranges: { start: number; end: number }[] = []
  let inHighlight = false
  let current: { start: number; end: number } | null = null

  for (const char of line) {
    if (char === '*') {
      if (!inHighlight) {
        current = { start: text.length, end: text.length }
        ranges.push(current)
      }
      inHighlight = !inHighlight
      continue
    }
    text += char
    if (inHighlight && current) current.end = text.length
  }
  return { text, ranges: ranges.filter((range) => range.end > range.start) }
}

function wrapText(ctx: CanvasRenderingContext2D, line: string, maxWidth: number): Row[] {
  const { text, ranges } = parseLine(line)
  const words: { text: string; start: number; end: number }[] = []
  let offset = 0
  for (const word of text.split(' ')) {
    words.push({ text: word, start: offset, end: offset + word.length })
    offset += word.length + 1
  }

  const rows: Row[] = []
  let current: typeof words = []
  const flush = () => {
    if (!current.length) return
    const start = current[0].start
    const end = current[current.length - 1].end
    rows.push({
      text: text.slice(start, end),
      ranges: ranges
        .filter((range) => range.start < end && range.end > start)
        .map((range) => ({ start: Math.max(range.start, start) - start, end: Math.min(range.end, end) - start })),
    })
    current = []
  }

  for (const word of words) {
    const candidate = [...current, word].map((item) => item.text).join(' ')
    if (current.length && ctx.measureText(candidate).width > maxWidth) flush()
    current.push(word)
  }
  flush()
  return rows
}

function drawBackground(ctx: CanvasRenderingContext2D, settings: CreatorSettings) {
  const gradient = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT)
  if (settings.mode === 'dark') {
    gradient.addColorStop(0, '#1B1B1B')
    gradient.addColorStop(1, '#0C0C0C')
  } else {
    gradient.addColorStop(0, '#FAF6EF')
    gradient.addColorStop(1, '#EDE3D4')
  }
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT)
}

export function drawSafeArea(ctx: CanvasRenderingContext2D, safe: SafeArea) {
  ctx.save()
  ctx.strokeStyle = 'rgba(255, 60, 60, 0.55)'
  ctx.setLineDash([24, 18])
  ctx.lineWidth = 4
  ctx.strokeRect(safe.left, safe.top, CANVAS_WIDTH - safe.left - safe.right, CANVAS_HEIGHT - safe.top - safe.bottom)
  ctx.restore()
}

/** Pick black or white text for a highlight band so the run stays readable. */
function contrastFor(color: string) {
  const hex = color.replace('#', '')
  if (hex.length !== 6) return '#FFFFFF'
  const r = parseInt(hex.slice(0, 2), 16)
  const g = parseInt(hex.slice(2, 4), 16)
  const b = parseInt(hex.slice(4, 6), 16)
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  return luminance > 0.6 ? '#141414' : '#FFFFFF'
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), Math.max(min, max))

export interface DrawOptions {
  backgroundImage?: HTMLImageElement | null
  preview?: boolean
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error(`تصویر بارگذاری نشد: ${src}`))
    image.src = src
  })
}

/** Short cover title taken from the reel's first sentence. */
export function deriveHook(text: string, maxLength = 58) {
  const first = text.trim().split(/\n|(?<=[.!؟])\s/)[0] ?? ''
  const clean = first.replace(/\s+/g, ' ').trim()
  if (clean.length <= maxLength) return clean
  const words = clean.slice(0, maxLength).split(' ')
  words.pop()
  return `${words.join(' ')}…`
}

/** Render one PNG without a visible canvas, ready for download or a batch. */
export async function renderPostBlob(settings: CreatorSettings): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = CANVAS_WIDTH
  canvas.height = CANVAS_HEIGHT
  const context = canvas.getContext('2d')
  if (!context) throw new Error('canvas 2d در دسترس نیست')
  const image = settings.backgroundImage ? await loadImage(settings.backgroundImage) : null
  drawPost(context, { ...settings, showSafeArea: false }, { backgroundImage: image, preview: false })
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('ساخت تصویر ناموفق بود'))), 'image/png')
  })
}

export const downloadBlob = (blob: Blob, fileName: string) => {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = fileName
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 4000)
}

export function drawTextLayer(ctx: CanvasRenderingContext2D, settings: CreatorSettings) {
  const theme = THEMES[settings.mode]
  const isCover = settings.kind === 'cover'
  const family = isCover ? 'IRTitr' : theme.font
  const weight = isCover ? 400 : theme.weight
  const { fontSize, lineHeight, safeArea } = settings
  const text = isCover ? settings.hook : settings.body
  const textColor = settings.textColor || (isCover ? theme.coverText : theme.text)
  const textOpacity = isCover ? theme.coverTextOpacity : theme.textOpacity
  const boxHighlight = settings.highlight === 'box'

  ctx.save()
  ctx.font = `${weight} ${fontSize}px ${family}`
  ctx.textBaseline = 'middle'
  ctx.direction = 'rtl'

  const blockLeft = safeArea.left
  const blockRight = CANVAS_WIDTH - safeArea.right
  const blockCenter = (blockLeft + blockRight) / 2
  const isRight = settings.align === 'right'
  const maxWidth = Math.max(blockRight - blockLeft, 120)
  const highlightColor = settings.highlightColor || theme.accent

  const top = safeArea.top + 40
  const bottom = CANVAS_HEIGHT - safeArea.bottom - 40
  const availableHeight = bottom - top

  let currentFontSize = fontSize
  let currentLineHeight = lineHeight
  let rows = text.split('\n').flatMap((line) => wrapText(ctx, line, maxWidth))

  // keep the whole paragraph inside the safe box by scaling type down, never up
  if (settings.fitInside) {
    for (let attempt = 0; attempt < 8 && rows.length * currentLineHeight > availableHeight; attempt += 1) {
      const factor = Math.max(availableHeight / (rows.length * currentLineHeight), 0.55)
      currentFontSize = Math.max(24, Math.round(currentFontSize * factor))
      currentLineHeight = Math.max(30, Math.round(currentLineHeight * factor))
      ctx.font = `${weight} ${currentFontSize}px ${family}`
      rows = text.split('\n').flatMap((line) => wrapText(ctx, line, maxWidth))
      if (currentFontSize <= 24) break
    }

    // last guard for absurdly long texts: drop the overflow rows, no half lines
    const maxRows = Math.max(1, Math.floor(availableHeight / currentLineHeight))
    if (rows.length > maxRows) {
      rows = rows.slice(0, maxRows)
      const last = rows[rows.length - 1]
      if (last) last.text = `${last.text.replace(/\s+\S*$/, '')}…`
    }
  }

  const widestRow = rows.reduce((widest, row) => Math.max(widest, ctx.measureText(row.text).width), 0)
  const blockHeight = Math.max(rows.length, 1) * currentLineHeight
  const center = clamp((top + bottom) / 2 + settings.offsetY, top + blockHeight / 2, bottom - blockHeight / 2)
  const startY = center - blockHeight / 2 + currentLineHeight / 2

  // the horizontal offset can shift the block, never past the safe box
  const anchorX = isRight
    ? clamp(blockRight + settings.offsetX, blockLeft + widestRow, blockRight)
    : clamp(blockCenter + settings.offsetX, blockLeft + widestRow / 2, blockRight - widestRow / 2)

  ctx.textAlign = isRight ? 'right' : 'center'

  rows.forEach((row, index) => {
    if (!row.text) return
    const y = startY + index * currentLineHeight
    const width = ctx.measureText(row.text).width
    const lineRight = isRight ? anchorX : anchorX + width / 2

    if (boxHighlight) {
      row.ranges.forEach((range) => {
        const before = ctx.measureText(row.text.slice(0, range.start)).width
        const runWidth = ctx.measureText(row.text.slice(range.start, range.end)).width
        const pad = currentFontSize * 0.3
        ctx.save()
        ctx.globalAlpha = 0.95
        ctx.fillStyle = highlightColor
        ctx.fillRect(lineRight - before - runWidth - pad * 0.5, y - currentLineHeight / 2 + currentLineHeight * 0.14, runWidth + pad, currentLineHeight * 0.72)
        ctx.restore()
      })
    }

    ctx.globalAlpha = textOpacity
    ctx.fillStyle = textColor
    ctx.fillText(row.text, anchorX, y)

    row.ranges.forEach((range) => {
      const before = ctx.measureText(row.text.slice(0, range.start)).width
      const runWidth = ctx.measureText(row.text.slice(range.start, range.end)).width
      ctx.save()
      ctx.beginPath()
      const pad = boxHighlight ? currentFontSize * 0.55 : currentFontSize * 0.45
      ctx.rect(lineRight - before - runWidth - pad, y - currentLineHeight / 2, runWidth + pad * 2, currentLineHeight)
      ctx.clip()
      ctx.globalAlpha = 1
      ctx.fillStyle = boxHighlight ? contrastFor(highlightColor) : highlightColor
      ctx.fillText(row.text, anchorX, y)
      ctx.restore()
    })
  })

  ctx.restore()
  ctx.globalAlpha = 1
}

export function drawPost(ctx: CanvasRenderingContext2D, settings: CreatorSettings, options: DrawOptions = {}) {
  ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT)
  if (options.backgroundImage?.complete) ctx.drawImage(options.backgroundImage, 0, 0, CANVAS_WIDTH, CANVAS_HEIGHT)
  else drawBackground(ctx, settings)
  drawTextLayer(ctx, settings)
  if (settings.showSafeArea && options.preview !== false) drawSafeArea(ctx, settings.safeArea)
}

export function renderTextLayer(settings: CreatorSettings) {
  const canvas = document.createElement('canvas')
  canvas.width = CANVAS_WIDTH
  canvas.height = CANVAS_HEIGHT
  const context = canvas.getContext('2d')
  if (!context) throw new Error('canvas 2d در دسترس نیست')
  drawTextLayer(context, settings)
  return canvas
}

export type TextAnimation =
  | 'fade-up'
  | 'fade-down'
  | 'scale-in'
  | 'zoom-out'
  | 'blur-in'
  | 'wipe-right'
  | 'wipe-up'
  | 'slide-right'
  | 'lines'
  | 'shine'

export const TEXT_ANIMATIONS: { id: TextAnimation; label: string; hint: string }[] = [
  { id: 'fade-up', label: 'محو از پایین', hint: 'آرام از پایین بالا می‌آید؛ امن و خوانا.' },
  { id: 'fade-down', label: 'محو از بالا', hint: 'از بالای کادر پایین می‌آید؛ مناسب هوک کوتاه.' },
  { id: 'scale-in', label: 'بزرگ‌شدن آرام', hint: 'از ۹۲٪ به اندازهٔ اصلی می‌رسد؛ تمرکز روی جمله.' },
  { id: 'zoom-out', label: 'کوچک‌شدن آرام', hint: 'از بزرگ به اندازهٔ اصلی می‌نشیند؛ شروع پرقدرت.' },
  { id: 'blur-in', label: 'از محو به واضح', hint: 'متن از تاری به واضح می‌رسد؛ حس سینمایی.' },
  { id: 'wipe-right', label: 'پرده از راست', hint: 'متن از سمت راست باز می‌شود؛ هم‌جهت فارسی.' },
  { id: 'wipe-up', label: 'پرده از پایین', hint: 'متن از پایین کادر بالا می‌آید.' },
  { id: 'slide-right', label: 'ورود از راست', hint: 'کل متن از راست سُر می‌خورد؛ سریع و تمیز.' },
  { id: 'lines', label: 'خط‌به‌خط', hint: 'خطوط با فاصلهٔ کوتاه ظاهر می‌شوند؛ مناسب متن چندخطی.' },
  { id: 'shine', label: 'درخشش', hint: 'یک نور روی متن می‌گذرد؛ برای ثانیهٔ اول.' },
]

const ANIMATION_EASE = (value: number) => 1 - (1 - clamp(value, 0, 1)) ** 3

/** Draw the transparent text layer over the video with one entrance animation. */
export function drawTextAnimation(
  ctx: CanvasRenderingContext2D,
  layer: HTMLCanvasElement,
  animation: TextAnimation,
  progress: number,
) {
  const t = clamp(progress, 0, 1)
  const eased = ANIMATION_EASE(t)
  ctx.save()

  switch (animation) {
    case 'fade-up':
      ctx.globalAlpha = eased
      ctx.drawImage(layer, 0, (1 - eased) * 90)
      break
    case 'fade-down':
      ctx.globalAlpha = eased
      ctx.drawImage(layer, 0, -(1 - eased) * 90)
      break
    case 'scale-in':
    case 'zoom-out': {
      const scale = animation === 'scale-in' ? 0.92 + 0.08 * eased : 1.14 - 0.14 * eased
      ctx.globalAlpha = eased
      ctx.translate(CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2)
      ctx.scale(scale, scale)
      ctx.translate(-CANVAS_WIDTH / 2, -CANVAS_HEIGHT / 2)
      ctx.drawImage(layer, 0, 0)
      break
    }
    case 'blur-in':
      ctx.globalAlpha = eased
      ctx.filter = `blur(${(1 - eased) * 16}px)`
      ctx.drawImage(layer, 0, 0)
      break
    case 'wipe-right':
      ctx.beginPath()
      ctx.rect(CANVAS_WIDTH * (1 - eased), 0, CANVAS_WIDTH * eased, CANVAS_HEIGHT)
      ctx.clip()
      ctx.drawImage(layer, 0, 0)
      break
    case 'wipe-up':
      ctx.beginPath()
      ctx.rect(0, CANVAS_HEIGHT * (1 - eased), CANVAS_WIDTH, CANVAS_HEIGHT * eased)
      ctx.clip()
      ctx.drawImage(layer, 0, 0)
      break
    case 'slide-right':
      ctx.globalAlpha = eased
      ctx.drawImage(layer, (1 - eased) * 180, 0)
      break
    case 'lines': {
      const bands = 12
      const bandHeight = CANVAS_HEIGHT / bands
      for (let index = 0; index < bands; index += 1) {
        const start = index * 0.035
        const bandProgress = ANIMATION_EASE((t - start) / 0.55)
        if (bandProgress <= 0) continue
        ctx.globalAlpha = bandProgress
        const y = index * bandHeight
        ctx.drawImage(layer, 0, y, CANVAS_WIDTH, bandHeight, 0, y + (1 - bandProgress) * 26, CANVAS_WIDTH, bandHeight)
      }
      break
    }
    case 'shine': {
      ctx.drawImage(layer, 0, 0)
      const sweep = (t - 0.15) / 0.7
      if (sweep > 0 && sweep < 1.15) {
        const x = -CANVAS_WIDTH * 0.4 + sweep * CANVAS_WIDTH * 1.8
        const gradient = ctx.createLinearGradient(x - 220, 0, x + 220, CANVAS_HEIGHT)
        gradient.addColorStop(0, 'rgba(255,255,255,0)')
        gradient.addColorStop(0.5, 'rgba(255,255,255,0.55)')
        gradient.addColorStop(1, 'rgba(255,255,255,0)')
        ctx.save()
        ctx.globalCompositeOperation = 'lighter'
        ctx.globalAlpha = 0.5
        ctx.fillStyle = gradient
        ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT)
        ctx.restore()
      }
      break
    }
    default:
      ctx.drawImage(layer, 0, 0)
  }

  ctx.restore()
}
