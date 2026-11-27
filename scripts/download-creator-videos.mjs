import fs from 'node:fs/promises'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dirname, '..')
try {
  process.loadEnvFile(path.join(ROOT, '.env'))
} catch {}

const KEY = process.env.PEXELS_API_KEY?.trim()
if (!KEY) {
  console.error('PEXELS_API_KEY نیست. یک کلید رایگان از pexels.com/api بگیر و در .env بگذار.')
  process.exit(1)
}

const OUT = path.join(ROOT, 'dashboard', 'public', 'creator', 'videos')
const MANIFEST = path.join(OUT, 'manifest.json')
const TARGET = 30
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36'

const QUERIES = [
  ['forest', 'جنگل'],
  ['jungle', 'جنگل بارانی'],
  ['rain', 'باران'],
  ['ocean waves', 'اقیانوس'],
  ['mountain fog', 'کوه و مه'],
  ['waterfall', 'آبشار'],
  ['river', 'رودخانه'],
  ['flowers', 'گل'],
  ['clouds sky', 'آسمان'],
  ['sunset nature', 'غروب'],
]

const slug = (value) => value.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase()

async function readManifest() {
  try {
    const body = JSON.parse(await fs.readFile(MANIFEST, 'utf8'))
    return Array.isArray(body.videos) ? body.videos : []
  } catch {
    return []
  }
}

async function search(query, page) {
  const url = new URL('https://api.pexels.com/videos/search')
  url.searchParams.set('query', query)
  url.searchParams.set('orientation', 'portrait')
  url.searchParams.set('per_page', '15')
  url.searchParams.set('page', String(page))
  const response = await fetch(url, { headers: { Authorization: KEY } })
  if (response.status === 401) throw new Error('PEXELS_API_KEY معتبر نیست.')
  if (response.status === 429) throw new Error('محدودیت درخواست Pexels؛ کمی بعد دوباره تلاش کن.')
  if (!response.ok) throw new Error(`Pexels ${response.status}: ${(await response.text()).slice(0, 200)}`)
  const body = await response.json()
  return Array.isArray(body.videos) ? body.videos : []
}

function pickFile(video) {
  if (!video || video.width >= video.height) return null
  const files = (video.video_files ?? []).filter((file) => file.file_type === 'video/mp4' && file.link)
  const vertical = files.filter((file) => file.height >= file.width).sort((a, b) => a.height - b.height)
  return vertical.find((file) => file.height >= 1280) ?? vertical.at(-1) ?? null
}

async function download(url, target) {
  const response = await fetch(url, { headers: { 'user-agent': USER_AGENT } })
  if (!response.ok) throw new Error(`دانلود ${response.status}`)
  const buffer = Buffer.from(await response.arrayBuffer())
  if (buffer.length < 100_000) throw new Error('فایل خیلی کوچک است.')
  const tmp = `${target}.tmp`
  await fs.writeFile(tmp, buffer)
  await fs.rename(tmp, target)
}

await fs.mkdir(OUT, { recursive: true })
const existing = (await readManifest()).filter((video) => video?.file)
const kept = []
for (const video of existing) {
  try {
    await fs.access(path.join(OUT, video.file))
    kept.push(video)
  } catch {}
}

const seen = new Set(kept.map((video) => video.file))
const entries = [...kept]

if (entries.length < TARGET) {
  for (const [query, label] of QUERIES) {
    if (entries.length >= TARGET) break
    let added = 0
    for (let page = 1; page <= 3 && added < 3 && entries.length < TARGET; page += 1) {
      const videos = await search(query, page)
      for (const video of videos) {
        if (added >= 3 || entries.length >= TARGET) break
        const file = pickFile(video)
        if (!file) continue
        const name = `${slug(query)}-${video.id}.mp4`
        if (seen.has(name)) continue
        const target = path.join(OUT, name)
        console.log(`↓ ${label} ${video.id} (${file.width}×${file.height}, ${video.duration}s)`)
        try {
          await download(file.link, target)
        } catch (error) {
          console.error(`  رد شد: ${error.message}`)
          continue
        }
        seen.add(name)
        added += 1
        entries.push({
          file: name,
          label: `${label} ${added}`,
          title: `${query} ${added}`,
          duration: Number(video.duration) || 0,
          width: file.width,
          height: file.height,
          source_url: video.url,
          author: video.user?.name ?? '',
          license: 'Pexels License',
        })
      }
      await new Promise((resolve) => setTimeout(resolve, 250))
    }
  }
}

const manifest = {
  source: 'Pexels',
  generated_at: new Date().toISOString(),
  videos: entries,
}
const tmp = `${MANIFEST}.tmp`
await fs.writeFile(tmp, JSON.stringify(manifest, null, 2))
await fs.rename(tmp, MANIFEST)
console.log(JSON.stringify({ videos: entries.length, target: TARGET, out: path.relative(ROOT, OUT) }))
if (entries.length < TARGET) {
  console.error(`فقط ${entries.length} از ${TARGET} ویدیو آماده شد؛ دوباره اجرا کن یا کوئری‌ها را عوض کن.`)
  process.exitCode = 2
}
