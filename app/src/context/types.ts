export type CurrentUser = {
  id: string
  name: string
  role: 'ADMIN' | 'MEMBER'
}

/** ログイン必須のハンドラーで使えるContextの変数。 */
export type AuthenticatedEnv = {
  Variables: {
    currentUser: CurrentUser
  }
}

declare module 'hono' {
  interface ContextVariableMap {
    currentUser: CurrentUser | null

    /** HTMXの部分HTMLリクエストかどうか。共通ミドルウェアが設定する。 */
    isHtmxPartialRequest: boolean
  }

  interface ContextRenderer {
    (content: string | Promise<string>, props: { title: string }): Response
  }
}
