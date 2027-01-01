export type Session = { token: string; maxAge: number }

export type SessionUser = {
  readonly id: string
  readonly name: string
  readonly role: 'ADMIN' | 'MEMBER'
}

export type SessionData = {
  user: SessionUser
  expiresAt: number
}
