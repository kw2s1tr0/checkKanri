import type { MiddlewareHandler } from 'hono'
import { getCookie } from 'hono/cookie'
import { HTTPException } from 'hono/http-exception'
import type { AuthenticatedEnv, CurrentUser } from '@/context/types'
import type { LoginService } from '@/services/login'

export const sessionCookieName: string = 'checkkanri_session'

/** セッションから有効な業務ユーザーを取り出し、現在のリクエストに設定する。 */
export function createSessionMiddleware(login: LoginService): MiddlewareHandler {
  return async (c, next): Promise<void> => {
    const token: string | undefined = getCookie(c, sessionCookieName)
    const user: CurrentUser | null = token ? await login.getSessionUser(token) : null
    c.set('currentUser', user)
    if (user) {
      c.header('Cache-Control', 'no-store')
    }
    await next()
  }
}

export const requireLogin: MiddlewareHandler<AuthenticatedEnv> = async (c, next) => {
  if (c.var.currentUser) {
    await next()
    return
  }
  if (c.req.method !== 'GET' && c.req.method !== 'HEAD') {
    throw new HTTPException(401)
  }
  if (c.var.isHtmxPartialRequest) {
    return c.body(null, 204, { 'HX-Redirect': '/login', 'Cache-Control': 'no-store' })
  }
  return c.redirect('/login', 303)
}
