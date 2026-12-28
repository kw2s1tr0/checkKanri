import { readFileSync } from 'node:fs'
import type { Manifest } from 'vite'

const manifest: Manifest | undefined = import.meta.env.PROD
  ? JSON.parse(readFileSync('dist/client/.vite/manifest.json', 'utf8'))
  : undefined

export function asset(path: string) {
  return '/' + (manifest ? manifest[path].file : path)
}
