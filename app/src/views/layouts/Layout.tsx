import type { Child } from 'hono/jsx'
import { readFileSync } from 'node:fs'
import type { Manifest } from 'vite'

const manifest: Manifest | undefined = import.meta.env.PROD
  ? JSON.parse(readFileSync('dist/client/.vite/manifest.json', 'utf8'))
  : undefined

function asset(path: string) {
  return '/' + (manifest ? manifest[path].file : path)
}

type Props = {
  title: string
  children: Child
  clientScripts?: string[]
}

export function Layout({ title, children, clientScripts = [] }: Props) {
  return (
    <html lang="ja">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{title}</title>
        {manifest
          ? <link rel="stylesheet" href={asset('style.css')} />
          : <script type="module" src={asset('src/assets/ts/app.ts')}></script>}
        {clientScripts.map(path => (
          <script key={path} type="module" src={asset(path)}></script>
        ))}
      </head>
      <body>{children}</body>
    </html>
  )
}
