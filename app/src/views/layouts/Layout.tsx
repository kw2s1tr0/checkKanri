import type { Child } from 'hono/jsx'
import { asset } from '@/views/asset'
import { Script } from '@/views/components/Script'

type Props = {
  title: string
  children: Child
}

export function Layout({ title, children }: Props) {
  return (
    <html lang="ja">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{title}</title>
        {import.meta.env.PROD && <link rel="stylesheet" href={asset('style.css')} />}
        <Script src="src/views/app.client.ts" />
      </head>
      <body>{children}</body>
    </html>
  )
}
