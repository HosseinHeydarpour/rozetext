import { execFile } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'

const ROOT = path.resolve(import.meta.dirname, '..')
const INPUT = path.join(ROOT, 'runtime', 'pexels-videos.json')
const OUT = path.join(ROOT, 'dashboard', 'public', 'creator', 'videos')
const MANIFEST = path.join(OUT, 'manifest.json')
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36'
const run = promisify(execFile)

let list
try {
  list = JSON.parse(await fs.readFile(INPUT, 'utf8'))
} catch {
  console.error(`ورودی پیدا نشد: ${path.relative(ROOT, INPUT)}`)
  process.exit(1)
}
if (!Array.isArray(list) || !list.length) {
  console.error('فهرست ویدیوها خالی است.')
  process.exit(1)
}

await fs.mkdir(OUT, { recursive: true })
const entries = []

for (const [index, video] of list.entries()) {
  const file = `${video.slug || 'clip'}-${video.id}.mp4`
  const output = path.join(OUT, file)
  let ready = false
  try {
    const stat = await fs.stat(output)
    ready = stat.size > 100_000
  } catch {}

  if (!ready) {
    const source = path.join(os.tmpdir(), `pexels-${video.id}.mp4`)
    console.log(`[${index + 1}/${list.length}] ↓ ${video.label}`)
    try {
      const response = await fetch(video.mp4, { headers: { 'user-agent': USER_AGENT } })
      if (!response.ok) throw new Error(`دانلود ${response.status}`)
      const buffer = Buffer.from(await response.arrayBuffer())
      if (buffer.length < 100_000) throw new Error('فایل خیلی کوچک است.')
      await fs.writeFile(source, buffer)
      await run(
        'ffmpeg',
        [
          '-hide_banner',
          '-loglevel',
          'error',
          '-y',
          '-i',
          source,
          '-t',
          '15',
          '-vf',
          'scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30',
          '-c:v',
          'libx264',
          '-preset',
          'medium',
          '-crf',
          '23',
          '-pix_fmt',
          'yuv420p',
          '-movflags',
          '+faststart',
          '-an',
          output,
        ],
        { timeout: 240_000, windowsHide: true, maxBuffer: 4 * 1024 * 1024 },
      )
      ready = true
    } catch (error) {
      console.error(`  رد شد: ${error.message}`)
    } finally {
      await fs.rm(source, { force: true }).catch(() => null)
    }
  } else {
    console.log(`[${index + 1}/${list.length}] = ${video.label}`)
  }

  if (!ready) continue
  let duration = 15
  try {
    const probe = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', output], {
      timeout: 30_000,
      windowsHide: true,
      maxBuffer: 1024 * 1024,
    })
    duration = Math.round(Number(probe.stdout.trim()) * 10) / 10
  } catch {}
  entries.push({
    file,
    label: video.label,
    title: video.title,
    duration,
    width: 1080,
    height: 1920,
    source_url: video.page,
    author: 'Pexels',
    license: 'Pexels License',
  })
}

const manifest = {
  source: 'Pexels',
  generated_at: new Date().toISOString(),
  videos: entries,
}
const tmp = `${MANIFEST}.tmp`
await fs.writeFile(tmp, JSON.stringify(manifest, null, 2))
await fs.rename(tmp, MANIFEST)
console.log(JSON.stringify({ videos: entries.length, target: list.length, out: path.relative(ROOT, OUT) }))
if (entries.length < list.length) process.exitCode = 2
