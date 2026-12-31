export type LoginSettings = {
  issuer: URL
  clientId: string
  clientSecret: string
  redirectUri: URL
  employeeCodeClaim: string
}

export type DemoLoginUser = { name: string; employeeCode: string }

export type LoginSession = { token: string; maxAge: number }

export type OidcLoginRequest = { url: URL; token: string; maxAge: number }

export enum LoginResult {
  SignedIn = 'SIGNED_IN',
  InvalidResponse = 'INVALID_RESPONSE',
  UnknownUser = 'UNKNOWN_USER',
}

export type LoginOutcome =
  | { result: LoginResult.SignedIn; session: LoginSession }
  | { result: LoginResult.InvalidResponse | LoginResult.UnknownUser }
