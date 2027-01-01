import type { Context } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import type { Session } from './types'

const sessionCookieName = 'checkkanri_session'

function sessionCookieOptions(secure: boolean) {
  return { path: '/', httpOnly: true, sameSite: 'Lax' as const, secure }
}

export function getSessionToken(c: Context): string | undefined {
  return getCookie(c, sessionCookieName)
}

export function setSessionCookie(c: Context, session: Session, secure: boolean): void {
  setCookie(c, sessionCookieName, session.token, { ...sessionCookieOptions(secure), maxAge: session.maxAge })
}

export function clearSessionCookie(c: Context, secure: boolean): void {
  deleteCookie(c, sessionCookieName, sessionCookieOptions(secure))
}
