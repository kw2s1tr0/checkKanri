import { Hono } from 'hono'
import { jsxRenderer } from 'hono/jsx-renderer'
import { serveStatic } from '@hono/node-server/serve-static'
import { checkController, demoQuestionPath } from '@/controllers/check'
import { Layout } from '@/views/layouts/Layout'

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

  app.get('/', (c) => c.redirect(demoQuestionPath))
  app.route('/check', checkController())

  return app
}
