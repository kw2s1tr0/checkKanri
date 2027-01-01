import type { MiddlewareHandler } from 'hono'
import { HTTPException } from 'hono/http-exception'
import type { AuthenticatedEnv } from '@/context/types'

/** チェックシートの新規作成は全体管理者に限る。 */
export const requireSystemAdmin: MiddlewareHandler<AuthenticatedEnv> = async (c, next): Promise<void> => {
  if (c.var.currentUser.role !== 'ADMIN') {
    throw new HTTPException(403)
  }
  await next()
}
