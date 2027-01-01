import type { Child } from 'hono/jsx'
import type { JSX } from 'hono/jsx/jsx-runtime'
import { Script, Stylesheet } from '@/views/components/Script'
import { Footer } from './footer'
import { Header } from './header'

type Props = {
  title: string
  children?: Child
}

/** 共通のスタイル、ヘッダーとフッターを含むHTML文書を描画する。 */
export function Layout({ title, children }: Props): JSX.Element {
  return (
    <html lang="ja">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{title}</title>
        <Stylesheet />
        <Script src="src/views/app.ts" />
        <link rel="icon" type="image/svg+xml" href="/images/favicon.svg" />
        <link rel="apple-touch-icon" sizes="180x180" href="/images/apple-touch-icon.png" />
      </head>
      <body>
        <Header />
        {children}
        <Footer />
      </body>
    </html>
  )
}
