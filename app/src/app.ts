import { Hono } from 'hono'
import { jsxRenderer } from 'hono/jsx-renderer'
import { serveStatic } from '@hono/node-server/serve-static'
import { Layout } from '@/views/layout'

declare module 'hono' {
  interface ContextRenderer {
    (content: string | Promise<string>, props: { title: string }): Response
  }
}

export function createApp() {
  const app = new Hono()

  app.use('/assets/*', serveStatic({
    root: './dist/client',
    onFound: (_, c) => c.header('Cache-Control', 'public, max-age=31536000, immutable'),
  }))

  app.use('*', jsxRenderer(Layout))

  app.get('/', (c) => c.render('', { title: 'checkKanri' }))

  return app
}
