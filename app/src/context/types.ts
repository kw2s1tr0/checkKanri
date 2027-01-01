import type { SessionUser } from '@/session/types'

declare module 'hono' {
  // biome-ignore lint/style/useConsistentTypeDefinitions: HonoのContext型を宣言マージで拡張する。
  interface ContextVariableMap {
    currentUser: CurrentUser | null

    /** HTMXの部分HTMLリクエストかどうか。共通ミドルウェアが設定する。 */
    isHtmxPartialRequest: boolean
  }

  // biome-ignore lint/style/useConsistentTypeDefinitions: Honoのレンダラー型を宣言マージで拡張する。
  interface ContextRenderer {
    // biome-ignore lint/style/useShorthandFunctionType: Honoのモジュール拡張はinterfaceの宣言マージで行う。
    (content: string | Promise<string>, props: { title: string }): Response
  }
}

export type CurrentUser = SessionUser

/** ログイン必須のハンドラーで使えるContextの変数。 */
export type AuthenticatedEnv = {
  // biome-ignore lint/style/useNamingConvention: HonoのEnvが要求するプロパティ名。
  Variables: {
    currentUser: CurrentUser
  }
}
