import * as oidc from 'openid-client'
import type { OidcAttemptRecord } from '@/repositories/login/types'
import type { LoginSettings } from './types'

export interface OidcClient {
  begin(): Promise<{ url: URL; attempt: OidcAttemptRecord }>
  employeeCode(callbackQuery: URLSearchParams, attempt: OidcAttemptRecord): Promise<string | null>
}

/** 接続先は設定済みの1つのIdPに固定する。 */
export function readLoginSettings(env: NodeJS.ProcessEnv): LoginSettings | null {
  const { OIDC_ISSUER, OIDC_CLIENT_ID, OIDC_CLIENT_SECRET, OIDC_REDIRECT_URI, OIDC_EMPLOYEE_CODE_CLAIM } = env
  if (!OIDC_ISSUER && !OIDC_CLIENT_ID && !OIDC_CLIENT_SECRET && !OIDC_REDIRECT_URI) {
    return null
  }
  if (!OIDC_ISSUER || !OIDC_CLIENT_ID || !OIDC_CLIENT_SECRET || !OIDC_REDIRECT_URI) {
    throw new Error('OIDCの接続設定が不足しています。')
  }

  const issuer: URL = new URL(OIDC_ISSUER)
  const redirectUri: URL = new URL(OIDC_REDIRECT_URI)
  const localCallback: boolean = redirectUri.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(redirectUri.hostname)
  if (issuer.protocol !== 'https:' || issuer.username || issuer.password || issuer.search || issuer.hash ||
      (redirectUri.protocol !== 'https:' && !localCallback) || redirectUri.username || redirectUri.password ||
      redirectUri.pathname !== '/login/callback' || redirectUri.search || redirectUri.hash) {
    throw new Error('OIDCの発行者URLまたはコールバックURLが不正です。')
  }
  const settings: LoginSettings = {
    issuer, clientId: OIDC_CLIENT_ID, clientSecret: OIDC_CLIENT_SECRET, redirectUri,
    employeeCodeClaim: OIDC_EMPLOYEE_CODE_CLAIM?.trim() || 'employee_code',
  }
  return settings
}

export function createOidcClient(settings: LoginSettings): OidcClient {
  let discovered: Promise<oidc.Configuration> | undefined
  function configuration(): Promise<oidc.Configuration> {
    discovered ??= oidc.discovery(settings.issuer, settings.clientId, settings.clientSecret, undefined, {
      execute: [oidc.enableNonRepudiationChecks],
    }).catch((error: unknown) => {
      discovered = undefined
      throw error
    })
    return discovered
  }

  return {
    async begin(): Promise<{ url: URL; attempt: OidcAttemptRecord }> {
      const config: oidc.Configuration = await configuration()
      const attempt: OidcAttemptRecord = {
        state: oidc.randomState(), nonce: oidc.randomNonce(), codeVerifier: oidc.randomPKCECodeVerifier(),
      }
      const challenge: string = await oidc.calculatePKCECodeChallenge(attempt.codeVerifier)
      const url: URL = oidc.buildAuthorizationUrl(config, {
        redirect_uri: settings.redirectUri.href,
        scope: 'openid',
        response_type: 'code',
        state: attempt.state,
        nonce: attempt.nonce,
        code_challenge: challenge,
        code_challenge_method: 'S256',
      })
      return { url, attempt }
    },

    async employeeCode(callbackQuery: URLSearchParams, attempt: OidcAttemptRecord): Promise<string | null> {
      const config: oidc.Configuration = await configuration()
      const callback: URL = new URL(settings.redirectUri)
      callback.search = callbackQuery.toString()
      try {
        const tokens = await oidc.authorizationCodeGrant(config, callback, {
          expectedState: attempt.state, expectedNonce: attempt.nonce,
          pkceCodeVerifier: attempt.codeVerifier, idTokenExpected: true,
        })
        const employeeCode: unknown = tokens.claims()?.[settings.employeeCodeClaim]
        return typeof employeeCode === 'string' && employeeCode.length > 0 ? employeeCode : null
      } catch (error: unknown) {
        if (error instanceof oidc.ResponseBodyError || error instanceof oidc.AuthorizationResponseError || error instanceof oidc.ClientError) {
          return null
        }
        throw error
      }
    },
  }
}
