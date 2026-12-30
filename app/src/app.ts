import { Hono, type Context } from 'hono'
import { jsxRenderer } from 'hono/jsx-renderer'
import { serveStatic } from '@hono/node-server/serve-static'
import postgres, { type Sql } from 'postgres'
import { checkSheetController } from '@/controllers/checkSheet'
import { errorPageController } from '@/controllers/errors'
import { handleError, handleNotFound } from '@/handlers/errors'
import { createCheckSheetRepository } from '@/repositories/checkSheet'
import { createCheckSheetService } from '@/services/checkSheet'
import type { CheckSheetService } from '@/services/checkSheet/types'
import { Layout } from '@/views/layout'

declare module 'hono' {
  interface ContextRenderer {
    (content: string | Promise<string>, props: { title: string }): Response
  }
}

export function createApp(): Hono {
  const app: Hono = new Hono()
  const db: Sql = postgres(process.env.DATABASE_URL ?? '')
  const checkSheetService: CheckSheetService = createCheckSheetService(createCheckSheetRepository(db))

  app.use('*', jsxRenderer(Layout))

  app.use('/assets/*', serveStatic({
    root: './dist/client',
    onFound: (_path: string, c: Context): void => c.header('Cache-Control', 'public, max-age=31536000, immutable'),
  }))
  app.use('/images/*', serveStatic({
    root: './dist/client',
    onFound: (_path: string, c: Context): void => c.header('Cache-Control', 'no-cache'),
  }))

  app.notFound(handleNotFound)
  app.onError(handleError)

  app.get('/', (c: Context): Response => c.render('', { title: 'checkKanri' }))
  app.route('/checkSheet', checkSheetController(checkSheetService))
  app.route('/errors', errorPageController())

  return app
}
