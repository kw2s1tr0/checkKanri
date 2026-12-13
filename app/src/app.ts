import { Hono } from 'hono'
import { serveStatic } from '@hono/node-server/serve-static'
import { checkController, demoQuestionPath } from '@/controllers/check'

export function createApp() {
  const app = new Hono()

  app.use('/assets/*', serveStatic({
    root: './dist/client',
    onFound: (_, c) => c.header('Cache-Control', 'public, max-age=31536000, immutable'),
  }))

  app.get('/', (c) => c.redirect(demoQuestionPath))
  app.route('/check', checkController())

  return app
}
