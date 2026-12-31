export type SessionUserRecord = {
  id: string
  name: string
  role: 'ADMIN' | 'MEMBER'
}

export type OidcAttemptRecord = {
  state: string
  nonce: string
  codeVerifier: string
}
