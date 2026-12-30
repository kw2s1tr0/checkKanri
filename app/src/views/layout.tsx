import type { Child } from 'hono/jsx'
import type { JSX } from 'hono/jsx/jsx-runtime'
import { Script, Stylesheet } from '@/views/components/Script'
import { Header } from './header'
import { Footer } from './footer'

type Props = {
  title: string
  children?: Child
}

export function Layout({ title, children }: Props): JSX.Element {
  return (
    <html lang="ja">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{title}</title>
        <Stylesheet />
        <Script src="src/views/app.ts" />
      </head>
      <body>
        <Header />
        {children}
        <Footer />
      </body>
    </html>
  )
}
