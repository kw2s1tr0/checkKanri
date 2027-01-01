import { Hono, type Context } from 'hono'
import { csrf } from 'hono/csrf'
import { jsxRenderer } from 'hono/jsx-renderer'
import { serveStatic } from '@hono/node-server/serve-static'
import postgres, { type Sql } from 'postgres'
import { checkSheetAnswerController } from '@/controllers/checkSheetAnswer'
import { checkSheetController } from '@/controllers/checkSheet'
import { checkSheetDispatchController } from '@/controllers/checkSheetDispatch'
import { errorPageController } from '@/controllers/errors'
import { loginController } from '@/controllers/login'
import { handleError, handleNotFound } from '@/handlers/errors'
import { authenticationMiddleware, createSessionMiddleware } from '@/middleware/authentication'
import { htmxMiddleware } from '@/middleware/htmx'
import { createCheckSheetRepository, createCheckSheetWriteRepository } from '@/repositories/checkSheet'
import { createCheckSheetAccessRepository } from '@/repositories/checkSheetAccess'
import { createCheckSheetAnswerRepository } from '@/repositories/checkSheetAnswer'
import { createCheckSheetDispatchRepository } from '@/repositories/checkSheetDispatch'
import { createUserRepository } from '@/repositories/user'
import { createCheckSheetService, type CheckSheetService } from '@/services/checkSheet'
import { createCheckSheetAccessService, type CheckSheetAccessService } from '@/services/checkSheetAccess'
import { createCheckSheetAnswerService, type CheckSheetAnswerService } from '@/services/checkSheetAnswer'
import { createCheckSheetDispatchService, type CheckSheetDispatchService } from '@/services/checkSheetDispatch'
import { createLoginService, type LoginService } from '@/services/login'
import { createSessionStore, type SessionStore } from '@/session'
import { Layout } from '@/views/layout'

export function createApp(): Hono {
  const app: Hono = new Hono()
  const db: Sql = postgres(process.env.DATABASE_URL ?? '')
  const checkSheetRepository = createCheckSheetRepository(db)
  const userRepository = createUserRepository(db)
  const accessService: CheckSheetAccessService = createCheckSheetAccessService(createCheckSheetAccessRepository(db))
  const dispatchService: CheckSheetDispatchService = createCheckSheetDispatchService(
    checkSheetRepository, createCheckSheetDispatchRepository(db), userRepository, accessService,
  )
  const checkSheetService: CheckSheetService = createCheckSheetService(
    checkSheetRepository,
    createCheckSheetWriteRepository(db),
    userRepository,
  )
  const sessionStore: SessionStore = createSessionStore()
  const loginService: LoginService = createLoginService(userRepository)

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

  app.use('*', createSessionMiddleware(sessionStore))
  app.use('*', csrf())

  app.notFound(handleNotFound)
  app.onError(handleError)

  app.route('/', loginController(loginService, sessionStore, !import.meta.env.DEV))
  app.route('/errors', errorPageController())

  // 公開ルートのあとに登録し、以降の業務ルートをログイン必須にする。
  app.use('*', authenticationMiddleware)
  app.get('/', (c: Context): Response => c.redirect('/checkSheet/list'))
  const answerService: CheckSheetAnswerService = createCheckSheetAnswerService(createCheckSheetAnswerRepository(db))
  app.route('/checkSheet/dispatches', checkSheetDispatchController(dispatchService))
  app.route('/checkSheet/answers', checkSheetAnswerController(answerService, checkSheetService, accessService))
  app.route('/checkSheet', checkSheetController(checkSheetService, accessService))

  return app
}
