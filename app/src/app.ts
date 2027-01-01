import process from 'node:process'
import { serveStatic } from '@hono/node-server/serve-static'
import { type Context, Hono } from 'hono'
import { csrf } from 'hono/csrf'
import { jsxRenderer } from 'hono/jsx-renderer'
import postgres, { type Sql } from 'postgres'
import { checkSheetController } from '@/controllers/checkSheet'
import { checkSheetAnswerController } from '@/controllers/checkSheetAnswer'
import { checkSheetDispatchController } from '@/controllers/checkSheetDispatch'
import { errorPageController } from '@/controllers/errors'
import { loginController } from '@/controllers/login'
import { handleError, handleNotFound } from '@/handlers/errors'
import { authenticationMiddleware, createSessionMiddleware } from '@/middleware/authentication'
import { htmxMiddleware } from '@/middleware/htmx'
import {
  createCheckSheetRepository,
  createCheckSheetWriteRepository,
} from '@/repositories/checkSheet'
import { createCheckSheetAccessRepository } from '@/repositories/checkSheetAccess'
import { createCheckSheetAnswerRepository } from '@/repositories/checkSheetAnswer'
import { createCheckSheetDispatchRepository } from '@/repositories/checkSheetDispatch'
import { createUserRepository } from '@/repositories/user'
import { type CheckSheetService, createCheckSheetService } from '@/services/checkSheet'
import {
  type CheckSheetAccessService,
  createCheckSheetAccessService,
} from '@/services/checkSheetAccess'
import {
  type CheckSheetAnswerService,
  createCheckSheetAnswerService,
} from '@/services/checkSheetAnswer'
import {
  type CheckSheetDispatchService,
  createCheckSheetDispatchService,
} from '@/services/checkSheetDispatch'
import { createLoginService, type LoginService } from '@/services/login'
import { createSessionStore, type SessionStore } from '@/session'
import { Layout } from '@/views/layout'

/** 共通ミドルウェアと公開・業務ルートを登録した Hono アプリを組み立てる。 */
export function createApp(): Hono {
  const app: Hono = new Hono()

  // RepositoryとServiceを組み立てて、各Controllerに渡す。
  // biome-ignore lint/style/noProcessEnv: アプリの組み立て時に実行環境から接続先を読む。
  const db: Sql = postgres(process.env.DATABASE_URL ?? '')
  const checkSheetRepository = createCheckSheetRepository(db)
  const userRepository = createUserRepository(db)
  const accessService: CheckSheetAccessService = createCheckSheetAccessService(
    createCheckSheetAccessRepository(db),
  )
  const dispatchService: CheckSheetDispatchService = createCheckSheetDispatchService(
    checkSheetRepository,
    createCheckSheetDispatchRepository(db),
    userRepository,
    accessService,
  )
  const checkSheetService: CheckSheetService = createCheckSheetService(
    checkSheetRepository,
    createCheckSheetWriteRepository(db),
    userRepository,
  )
  const answerService: CheckSheetAnswerService = createCheckSheetAnswerService(
    createCheckSheetAnswerRepository(db),
  )
  const sessionStore: SessionStore = createSessionStore()
  const loginService: LoginService = createLoginService(userRepository)

  // 通常ページとHTMXの部分更新が共通で使う処理を登録する。
  app.use('*', htmxMiddleware)
  app.use('*', jsxRenderer(Layout))

  // ファイル名にハッシュが付くビルド成果物は長期キャッシュする。
  app.use(
    '/assets/*',
    serveStatic({
      root: './dist/client',
      onFound: (_path: string, c: Context): void =>
        c.header('Cache-Control', 'public, max-age=31536000, immutable'),
    }),
  )

  // アイコンなど同じURLで更新する画像は、表示時に再検証する。
  app.use(
    '/images/*',
    serveStatic({
      root: './dist/client',
      onFound: (_path: string, c: Context): void => c.header('Cache-Control', 'no-cache'),
    }),
  )

  // 公開ルートも含め、セッションからユーザーを取得してフォーム送信元を検証する。
  app.use('*', createSessionMiddleware(sessionStore))
  app.use('*', csrf())

  // 未登録のURLと、各Controllerで処理されなかった例外をエラーページに誘導する。
  app.notFound(handleNotFound)
  app.onError(handleError)

  // ログイン画面とエラーページには未ログインでもアクセスできる。
  app.route('/', loginController(loginService, sessionStore, !import.meta.env.DEV))
  app.route('/errors', errorPageController())

  // 公開ルートのあとに登録し、以降の業務ルートをログイン必須にする。
  app.use('*', authenticationMiddleware)

  // ログイン後のトップはチェックシート一覧に誘導する。
  app.get('/', (c: Context): Response => c.redirect('/checkSheet/list'))

  // 配布と回答の専用ルートを先に登録し、そのあとで実行IDを受ける詳細ルートを登録する。
  app.route('/checkSheet/dispatches', checkSheetDispatchController(dispatchService))
  app.route(
    '/checkSheet/answers',
    checkSheetAnswerController(answerService, checkSheetService, accessService),
  )
  app.route('/checkSheet', checkSheetController(checkSheetService, accessService))

  return app
}
