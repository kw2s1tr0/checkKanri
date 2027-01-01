import type { MiddlewareHandler } from 'hono'
import type { AuthenticatedEnv } from '@/context/types'
import { getSessionCookie } from '@/cookie'
import type { SessionCookie } from '@/cookie/types'
import { HttpStatus } from '@/http/status'
import type { SessionStore } from '@/session'
import type { SessionData } from '@/session/types'

/** セッションに入っているユーザーを現在のリクエストに設定する。 */
export function createSessionMiddleware(sessions: SessionStore): MiddlewareHandler {
  return async (c, next): Promise<void> => {
    const cookie: SessionCookie | null = getSessionCookie(c)
    const session: SessionData | null = cookie ? sessions.get(cookie.token) : null
    c.set('currentUser', session?.user ?? null)

    if (session) {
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
    return c.body(null, HttpStatus.NoContent, {
      'HX-Redirect': '/dev/login',
      'Cache-Control': 'no-store',
    })
  }
  return c.redirect('/dev/login', HttpStatus.SeeOther)
}
