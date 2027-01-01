import { randomBytes } from 'node:crypto'
import type { Session, SessionData, SessionUser } from './types'

const sessionDurationSeconds = 8 * 60 * 60

export interface SessionStore {
  getUser(token: string): SessionUser | null
  create(user: SessionUser): Session
  revoke(token: string): void
}

export function createSessionStore(): SessionStore {
  const sessions: Map<string, SessionData> = new Map()

  return {
    getUser(token: string): SessionUser | null {
      const session: SessionData | undefined = sessions.get(token)
      if (!session) {
        return null
      }
      if (session.expiresAt <= Date.now()) {
        sessions.delete(token)
        return null
      }
      return session.user
    },

    create(user: SessionUser): Session {
      const now: number = Date.now()
      for (const [token, session] of sessions) {
        if (session.expiresAt <= now) {
          sessions.delete(token)
        }
      }
      const session: Session = { token: randomBytes(32).toString('base64url'), maxAge: sessionDurationSeconds }
      sessions.set(session.token, { user, expiresAt: now + session.maxAge * 1000 })
      return session
    },

    revoke(token: string): void {
      sessions.delete(token)
    },
  }
}
