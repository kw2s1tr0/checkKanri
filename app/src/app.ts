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
import { createRequireSheetAdmin } from '@/middleware/checkSheetAuthorization'
import { htmxMiddleware } from '@/middleware/htmx'
import { createSessionMiddleware, requireLogin } from '@/middleware/requireLogin'
import { createCheckSheetRepository, createCheckSheetWriteRepository } from '@/repositories/checkSheet'
import { createCheckSheetAccessRepository } from '@/repositories/checkSheetAccess'
import { createCheckSheetAnswerRepository } from '@/repositories/checkSheetAnswer'
import { createCheckSheetDispatchRepository } from '@/repositories/checkSheetDispatch'
import { createLoginRepository } from '@/repositories/login'
import { createUserRepository } from '@/repositories/user'
import { createCheckSheetService, type CheckSheetService } from '@/services/checkSheet'
import { createCheckSheetAccessService, type CheckSheetAccessService } from '@/services/checkSheetAccess'
import { createCheckSheetAnswerService, type CheckSheetAnswerService } from '@/services/checkSheetAnswer'
import { createCheckSheetDispatchService, type CheckSheetDispatchService } from '@/services/checkSheetDispatch'
import { createLoginService, type LoginService } from '@/services/login'
import { createOidcClient, readLoginSettings } from '@/services/login/oidc'
import { Layout } from '@/views/layout'

export function createApp(): Hono {
  const app: Hono = new Hono()
  const db: Sql = postgres(process.env.DATABASE_URL ?? '')
  const sheets = createCheckSheetRepository(db)
  const users = createUserRepository(db)
  const dispatchService: CheckSheetDispatchService = createCheckSheetDispatchService(
    sheets, createCheckSheetDispatchRepository(db), users,
  )
  const access: CheckSheetAccessService = createCheckSheetAccessService(createCheckSheetAccessRepository(db))
  const checkSheetService: CheckSheetService = createCheckSheetService(
    sheets,
    createCheckSheetWriteRepository(db),
    users,
  )
  const loginSettings = readLoginSettings(process.env)
  const login: LoginService = createLoginService(
    createLoginRepository(db), users, loginSettings ? createOidcClient(loginSettings) : null,
    import.meta.env.DEV && loginSettings === null,
  )
  const secureCookies: boolean = loginSettings ? loginSettings.redirectUri.protocol === 'https:' : !import.meta.env.DEV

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

  app.use('*', createSessionMiddleware(login))
  app.use('*', csrf(loginSettings ? { origin: loginSettings.redirectUri.origin } : undefined))

  app.notFound(handleNotFound)
  app.onError(handleError)

  app.get('/', (c: Context): Response => c.redirect('/checkSheet/list'))
  const answers: CheckSheetAnswerService = createCheckSheetAnswerService(createCheckSheetAnswerRepository(db))
  app.route('/checkSheet/dispatches', checkSheetDispatchController(dispatchService, requireLogin, createRequireSheetAdmin(access)))
  app.route('/checkSheet/answers', checkSheetAnswerController(answers, checkSheetService, access, requireLogin))
  app.route('/checkSheet', checkSheetController(checkSheetService, access, requireLogin))
  app.route('/login', loginController(login, secureCookies))
  app.route('/errors', errorPageController())

  return app
}
