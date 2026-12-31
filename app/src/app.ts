import { Hono, type Context } from 'hono'
import { jsxRenderer } from 'hono/jsx-renderer'
import { serveStatic } from '@hono/node-server/serve-static'
import postgres, { type Sql } from 'postgres'
import type { CurrentUser } from '@/context/types'
import { checkSheetAnswerController } from '@/controllers/checkSheetAnswer'
import { checkSheetController } from '@/controllers/checkSheet'
import { errorPageController } from '@/controllers/errors'
import { handleError, handleNotFound } from '@/handlers/errors'
import { htmxMiddleware } from '@/middleware/htmx'
import { createRequireLoginMiddleware } from '@/middleware/requireLogin'
import { createCheckSheetRepository, createCheckSheetWriteRepository } from '@/repositories/checkSheet'
import { createCheckSheetAnswerRepository } from '@/repositories/checkSheetAnswer'
import { createUserRepository } from '@/repositories/user'
import { createCheckSheetService, type CheckSheetService } from '@/services/checkSheet'
import { createCheckSheetAnswerService, type CheckSheetAnswerService } from '@/services/checkSheetAnswer'
import { Layout } from '@/views/layout'

export function createApp(): Hono {
  const app: Hono = new Hono()
  const db: Sql = postgres(process.env.DATABASE_URL ?? '')
  const checkSheetService: CheckSheetService = createCheckSheetService(
    createCheckSheetRepository(db),
    createCheckSheetWriteRepository(db),
    createUserRepository(db),
  )
  const demoUser: CurrentUser | null = import.meta.env.DEV ? {
    id: process.env.CHECKKANRI_DEMO_USER_ID ?? 'fc22ef90-be73-4c23-8c37-138f45984b05',
    name: 'デモ全体管理者',
    role: 'ADMIN',
  } : null

  app.use('*', htmxMiddleware)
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

  app.get('/', (c: Context): Response => c.redirect('/checkSheet/list'))
  const requireLogin = createRequireLoginMiddleware(demoUser)
  const answers: CheckSheetAnswerService = createCheckSheetAnswerService(createCheckSheetAnswerRepository(db))
  app.route('/checkSheet/answers', checkSheetAnswerController(answers, checkSheetService, requireLogin))
  app.route('/checkSheet', checkSheetController(checkSheetService, requireLogin))
  app.route('/errors', errorPageController())

  return app
}
