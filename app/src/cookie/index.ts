import type { Context } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import type { Session } from '@/session/types'
import type { SessionCookie } from './types'

const sessionCookieName = 'checkkanri_session'

/** 発行と削除で共有するパスとCookie属性を組み立てる。 */
function sessionCookieOptions(secure: boolean) {
  return { path: '/', httpOnly: true, sameSite: 'Lax' as const, secure }
}

/** リクエストからセッションCookieを読み取り、値がなければnullを返す。 */
export function getSessionCookie(c: Context): SessionCookie | null {
  const token: string | undefined = getCookie(c, sessionCookieName)
  if (!token) {
    return null
  }

  const cookie: SessionCookie = { token }
  return cookie
}

/** 新しいセッションの識別子を有効期間付きでCookieに設定する。 */
export function setSessionCookie(c: Context, session: Session, secure: boolean): void {
  setCookie(c, sessionCookieName, session.token, {
    ...sessionCookieOptions(secure),
    maxAge: session.maxAge,
  })
}

/** 発行時と同じパスのセッションCookieを失効させる。 */
export function clearSessionCookie(c: Context, secure: boolean): void {
  deleteCookie(c, sessionCookieName, sessionCookieOptions(secure))
}
