import { Hono } from 'hono'
import { jsxRenderer } from 'hono/jsx-renderer'
import { serveStatic } from '@hono/node-server/serve-static'
import { checkSheetController } from '@/controllers/checkSheet'
import { errorPageController } from '@/controllers/errors'
import { handleError, handleNotFound } from '@/handlers/errors'
import { createCheckSheetService } from '@/services/checkSheet'
import { Layout } from '@/views/layout'

declare module 'hono' {
  interface ContextRenderer {
    (content: string | Promise<string>, props: { title: string }): Response
  }
}

export function createApp() {
  const app = new Hono()

  app.use('*', jsxRenderer(Layout))

  app.use('/assets/*', serveStatic({
    root: './dist/client',
    onFound: (_, c) => c.header('Cache-Control', 'public, max-age=31536000, immutable'),
  }))

  app.notFound(handleNotFound)
  app.onError(handleError)

  app.get('/', (c) => c.render('', { title: 'checkKanri' }))
  app.route('/checkSheet', checkSheetController(createCheckSheetService()))
  app.route('/errors', errorPageController())

  return app
}
