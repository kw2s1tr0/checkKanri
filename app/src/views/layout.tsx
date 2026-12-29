import type { Child } from 'hono/jsx'
import { Script, Stylesheet } from '@/views/components/Script'

type Props = {
  title: string
  children?: Child
}

export function Layout({ title, children }: Props) {
  return (
    <html lang="ja">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{title}</title>
        <Stylesheet />
        <Script src="src/views/app.ts" />
      </head>
      <body>{children}</body>
    </html>
  )
}
