import { createHash, randomBytes } from 'node:crypto'
import type { CurrentUser } from '@/context/types'
import type { LoginRepository } from '@/repositories/login'
import type { OidcAttemptRecord } from '@/repositories/login/types'
import type { UserRepository } from '@/repositories/user'
import type { OidcClient } from './oidc'
import { LoginResult, type DemoLoginUser, type LoginOutcome, type LoginSession, type OidcLoginRequest } from './types'

const sessionDurationSeconds = 8 * 60 * 60
const oidcAttemptDurationSeconds = 5 * 60

function tokenHash(value: string): string {
  return createHash('sha256').update(value).digest('hex')
}

export interface LoginService {
  readonly oidcAvailable: boolean
  readonly demoAvailable: boolean
  getSessionUser(token: string): Promise<CurrentUser | null>
  beginOidc(): Promise<OidcLoginRequest | null>
  completeOidc(token: string, query: URLSearchParams): Promise<LoginOutcome>
  getDemoUsers(): Promise<DemoLoginUser[]>
  completeDemo(employeeCode: string): Promise<LoginOutcome>
  logout(token: string): Promise<void>
}

export function createLoginService(
  login: LoginRepository, users: UserRepository, oidc: OidcClient | null, demoAvailable: boolean,
): LoginService {
  async function signIn(employeeCode: string): Promise<LoginOutcome> {
    const user = await users.findActiveByEmployeeCode(employeeCode)
    if (user === null) {
      return { result: LoginResult.UnknownUser }
    }
    const session: LoginSession = { token: randomBytes(32).toString('base64url'), maxAge: sessionDurationSeconds }
    await login.createSession(tokenHash(session.token), user.id, new Date(Date.now() + session.maxAge * 1000))
    return { result: LoginResult.SignedIn, session }
  }

  return {
    oidcAvailable: oidc !== null,
    demoAvailable,

    async getSessionUser(token: string): Promise<CurrentUser | null> {
      return login.findSessionUser(tokenHash(token))
    },

    async beginOidc(): Promise<OidcLoginRequest | null> {
      if (oidc === null) {
        return null
      }
      const { url, attempt } = await oidc.begin()
      const request: OidcLoginRequest = { url, token: randomBytes(32).toString('base64url'), maxAge: oidcAttemptDurationSeconds }
      await login.storeOidcAttempt(tokenHash(request.token), attempt, new Date(Date.now() + request.maxAge * 1000))
      return request
    },

    async completeOidc(token: string, query: URLSearchParams): Promise<LoginOutcome> {
      if (oidc === null) {
        return { result: LoginResult.InvalidResponse }
      }
      const attempt: OidcAttemptRecord | null = await login.takeOidcAttempt(tokenHash(token))
      if (attempt === null) {
        return { result: LoginResult.InvalidResponse }
      }
      const employeeCode: string | null = await oidc.employeeCode(query, attempt)
      return employeeCode === null ? { result: LoginResult.InvalidResponse } : signIn(employeeCode)
    },

    async getDemoUsers(): Promise<DemoLoginUser[]> {
      if (!demoAvailable) {
        return []
      }
      const activeUsers = await users.findActiveUsers()
      return activeUsers.flatMap(({ name, employeeCode }) =>
        employeeCode?.match(/^DEMO[0-9]+$/) ? [{ name, employeeCode }] : [])
    },

    async completeDemo(employeeCode: string): Promise<LoginOutcome> {
      if (!demoAvailable || !/^DEMO[0-9]+$/.test(employeeCode)) {
        return { result: LoginResult.InvalidResponse }
      }
      return signIn(employeeCode)
    },

    async logout(token: string): Promise<void> {
      await login.deleteSession(tokenHash(token))
    },
  }
}
