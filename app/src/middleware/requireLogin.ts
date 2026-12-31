import type { MiddlewareHandler } from 'hono'
import { HTTPException } from 'hono/http-exception'
import type { AuthenticatedEnv, CurrentUser } from '@/context/types'

/** ログイン済みのユーザーをContextに設定し、未ログインなら401にする。 */
export function createRequireLoginMiddleware(demoUser: CurrentUser | null): MiddlewareHandler<AuthenticatedEnv> {
  return async (c, next): Promise<void> => {
    // ログイン実装までは開発用ユーザーを使う。
    if (demoUser === null) {
      throw new HTTPException(401)
    }

    c.set('currentUser', demoUser)
    await next()
  }
}
