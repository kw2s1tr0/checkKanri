import { randomBytes } from 'node:crypto'
import type { Session, SessionData, SessionUser } from './types'

const secondsPerHour = 3600
const millisecondsPerSecond = 1000
const sessionDurationHours = 8
const sessionDurationSeconds = sessionDurationHours * secondsPerHour
const sessionTokenBytes = 32

export interface SessionStore {
  /** 有効期限内のセッションを取得する。該当しなければnullを返す。 */
  get(token: string): SessionData | null

  /** ユーザー情報を保持し、Cookieへ渡す識別子と有効期間を発行する。 */
  create(user: SessionUser): Session

  /** 指定セッションを削除する。削除済みのセッションにも使える。 */
  revoke(token: string): void
}

/** このアプリインスタンスのセッションを管理するメモリストアを作る。 */
export function createSessionStore(): SessionStore {
  const sessions: Map<string, SessionData> = new Map()

  return {
    get(token: string): SessionData | null {
      const session: SessionData | undefined = sessions.get(token)
      if (!session) {
        return null
      }

      if (session.expiresAt <= Date.now()) {
        sessions.delete(token)
        return null
      }

      return session
    },

    create(user: SessionUser): Session {
      // 期限切れで参照されなくなったセッションも、新規発行の際に回収する。
      const now: number = Date.now()
      for (const [token, session] of sessions) {
        if (session.expiresAt <= now) {
          sessions.delete(token)
        }
      }

      const session: Session = {
        token: randomBytes(sessionTokenBytes).toString('base64url'),
        maxAge: sessionDurationSeconds,
      }
      const sessionData: SessionData = {
        user,
        expiresAt: now + session.maxAge * millisecondsPerSecond,
      }
      sessions.set(session.token, sessionData)
      return session
    },

    revoke(token: string): void {
      sessions.delete(token)
    },
  }
}
