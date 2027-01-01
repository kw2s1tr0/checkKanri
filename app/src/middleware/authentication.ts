import type { MiddlewareHandler } from 'hono'
import type { AuthenticatedEnv, CurrentUser } from '@/context/types'
import { httpStatus } from '@/http/status'
import type { SessionStore } from '@/session'
import { getSessionToken } from '@/session/cookie'

/** セッションに入っているユーザーを現在のリクエストに設定する。 */
export function createSessionMiddleware(sessions: SessionStore): MiddlewareHandler {
  return async (c, next): Promise<void> => {
    const token: string | undefined = getSessionToken(c)
    const user: CurrentUser | null = token ? sessions.getUser(token) : null
    c.set('currentUser', user)

    if (user) {
      c.header('Cache-Control', 'no-store')
    }
    await next()
  }
}

/** 未ログインの業務リクエストをデモログイン画面に誘導する。 */
export const authenticationMiddleware: MiddlewareHandler<AuthenticatedEnv> = async (c, next) => {
  if (c.var.currentUser) {
    await next()
    return
  }

  // HTMXでもログイン画面をページ全体に表示する。
  if (c.var.isHtmxPartialRequest) {
    return c.body(null, httpStatus.noContent, {
      'HX-Redirect': '/dev/login',
      'Cache-Control': 'no-store',
    })
  }
  return c.redirect('/dev/login', httpStatus.seeOther)
}
