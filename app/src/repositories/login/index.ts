import type { Sql } from 'postgres'
import type { OidcAttemptRecord, SessionUserRecord } from './types'

export interface LoginRepository {
  findSessionUser(tokenHash: string): Promise<SessionUserRecord | null>
  createSession(tokenHash: string, userId: string, expiresAt: Date): Promise<void>
  deleteSession(tokenHash: string): Promise<void>
  storeOidcAttempt(tokenHash: string, attempt: OidcAttemptRecord, expiresAt: Date): Promise<void>
  takeOidcAttempt(tokenHash: string): Promise<OidcAttemptRecord | null>
}

export function createLoginRepository(db: Sql): LoginRepository {
  return {
    async findSessionUser(tokenHash: string): Promise<SessionUserRecord | null> {
      const [user] = await db<[SessionUserRecord?]>`
        SELECT account.id, account.name, account.role
        FROM login_sessions AS session
        JOIN users AS account ON account.id = session.user_id
        WHERE session.token_hash = ${tokenHash} AND session.expires_at > now() AND account.active
      `
      return user ?? null
    },

    async createSession(tokenHash: string, userId: string, expiresAt: Date): Promise<void> {
      await db.begin(async (tx): Promise<void> => {
        await tx`DELETE FROM login_sessions WHERE expires_at <= now()`
        await tx`
          INSERT INTO login_sessions (token_hash, user_id, expires_at)
          VALUES (${tokenHash}, ${userId}, ${expiresAt})
        `
      })
    },

    async deleteSession(tokenHash: string): Promise<void> {
      await db`DELETE FROM login_sessions WHERE token_hash = ${tokenHash}`
    },

    async storeOidcAttempt(tokenHash: string, attempt: OidcAttemptRecord, expiresAt: Date): Promise<void> {
      await db.begin(async (tx): Promise<void> => {
        await tx`DELETE FROM oidc_login_attempts WHERE expires_at <= now()`
        await tx`
          INSERT INTO oidc_login_attempts (token_hash, state, nonce, code_verifier, expires_at)
          VALUES (${tokenHash}, ${attempt.state}, ${attempt.nonce}, ${attempt.codeVerifier}, ${expiresAt})
        `
      })
    },

    async takeOidcAttempt(tokenHash: string): Promise<OidcAttemptRecord | null> {
      const [attempt] = await db<[OidcAttemptRecord?]>`
        DELETE FROM oidc_login_attempts
        WHERE token_hash = ${tokenHash} AND expires_at > now()
        RETURNING state, nonce, code_verifier AS "codeVerifier"
      `
      return attempt ?? null
    },
  }
}
