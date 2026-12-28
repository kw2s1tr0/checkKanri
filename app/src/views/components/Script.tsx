import { readFileSync } from 'node:fs'
import type { Manifest } from 'vite'

const manifest: Manifest | undefined = import.meta.env.PROD
  ? JSON.parse(readFileSync('dist/client/.vite/manifest.json', 'utf8'))
  : undefined

function asset(path: string) {
  return '/' + (manifest ? manifest[path].file : path)
}

type Props = {
  src: string
}

export function Script({ src }: Props) {
  return <script type="module" src={asset(src)}></script>
}

export function Stylesheet() {
  return manifest
    ? <link rel="stylesheet" href={asset('style.css')} />
    : <Script src="src/views/app.ts" />
}
