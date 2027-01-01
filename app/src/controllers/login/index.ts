import { type Context, Hono } from 'hono'
import { clearSessionCookie, getSessionCookie, setSessionCookie } from '@/cookie'
import type { SessionCookie } from '@/cookie/types'
import { handleError } from '@/handlers/errors'
import { httpStatus } from '@/http/status'
import type { LoginService } from '@/services/login'
import type { SessionStore } from '@/session'
import type { Session, SessionUser } from '@/session/types'
import { LoginView } from '@/views/login/page'
import type { LoginViewProps } from '@/views/login/types'
import { DemoLoginFormError } from './errors'
import type { DemoLoginForm } from './types'
import { validateDemoLoginForm } from './validation'

/** デモログインとログアウトのルートを登録する。 */
export function loginController(
  service: LoginService,
  sessions: SessionStore,
  secureCookies: boolean,
): Hono {
  const app: Hono = new Hono()

  /** 選べるデモユーザーと、ログインに失敗した理由を表示する。 */
  async function renderLogin(c: Context, error?: string): Promise<Response> {
    c.header('Cache-Control', 'no-store')
    const props: LoginViewProps = { demoUsers: await service.getDemoUsers(), error }
    return c.render(LoginView(props), { title: 'デモログイン' })
  }

  // デモユーザーの選択に不備があれば、理由をログイン画面に表示する。
  app.onError((error, c): Response | Promise<Response> => {
    if (error instanceof DemoLoginFormError) {
      c.status(httpStatus.badRequest)
      return renderLogin(c, error.message)
    }
    return handleError(error, c)
  })

  // ログインに使えるデモユーザーを表示する。
  app.get('/dev/login', (c): Promise<Response> => renderLogin(c))

  // 選ばれたデモユーザーのセッションを発行し、チェックシート一覧へ移動する。
  app.post('/dev/login', async (c): Promise<Response> => {
    const body: Record<string, unknown> = await c.req.parseBody({ all: true })
    const form: DemoLoginForm = validateDemoLoginForm(body)
    const user: SessionUser = await service.getLoginUser(form.userId)

    // ログインし直した場合も、以前のセッションを使い続けないようにする。
    const session: Session = sessions.create(user)
    const previousCookie: SessionCookie | null = getSessionCookie(c)
    if (previousCookie) {
      sessions.revoke(previousCookie.token)
    }

    c.header('Cache-Control', 'no-store')
    setSessionCookie(c, session, secureCookies)
    return c.redirect('/checkSheet/list', httpStatus.seeOther)
  })

  // セッションとCookieを削除し、デモログイン画面へ戻る。
  app.post('/logout', (c): Response => {
    const cookie: SessionCookie | null = getSessionCookie(c)
    if (cookie) {
      sessions.revoke(cookie.token)
    }

    c.header('Cache-Control', 'no-store')
    clearSessionCookie(c, secureCookies)
    return c.redirect('/dev/login', httpStatus.seeOther)
  })

  return app
}
