export type Session = { token: string; maxAge: number }

export type SessionUser = {
  readonly id: string
  readonly name: string
  readonly role: 'ADMIN' | 'MEMBER'
}

export type SessionData = {
  readonly user: SessionUser
  readonly expiresAt: number
}
