import { readFile } from 'node:fs/promises'
import path from 'node:path'

export const ROOT = path.join(process.cwd(), '..')

export async function readEnv() {
  const env: Record<string, string> = {}
  let error: string | null = null
  try {
    const text = await readFile(path.join(ROOT, '.env'), 'utf8')
    for (const line of text.split(/\r?\n/)) {
      const match = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/)
      if (match) env[match[1]] = match[2].trim()
    }
  } catch (cause) {
    error = String((cause as Error).message ?? cause)
  }
  return { env, error }
}

/** Reject a browser request from another origin; local CLI calls without Origin still work. */
export function sameOrigin(request: Request) {
  const origin = request.headers.get('origin')
  if (!origin) return true
  try {
    return new URL(origin).host === request.headers.get('host')
  } catch {
    return false
  }
}
