import type { MiddlewareHandler } from 'hono'
import { HTTPException } from 'hono/http-exception'
import type { AuthenticatedEnv } from '@/context/types'
import type { CheckSheetAccess } from '@/domain/checkSheetAccess/entity'
import type { CheckSheetAccessService } from '@/services/checkSheetAccess'

/** チェックシートの新規作成は全体管理者に限る。 */
export const requireSystemAdmin: MiddlewareHandler<AuthenticatedEnv> = async (c, next): Promise<void> => {
  if (c.var.currentUser.role !== 'ADMIN') {
    throw new HTTPException(403)
  }
  await next()
}

/** 配布の作成は対象シートの管理者に限る。 */
export function createRequireSheetAdmin(access: CheckSheetAccessService): MiddlewareHandler<AuthenticatedEnv> {
  return async (c, next): Promise<void> => {
    const checkSheetId: string | undefined = c.req.param('checkSheetId')
    if (!checkSheetId) {
      throw new HTTPException(400)
    }
    const authorization: CheckSheetAccess = await access.getAccess(c.var.currentUser, { checkSheetId })
    if (!authorization.canDispatch(checkSheetId)) {
      throw new HTTPException(403)
    }
    await next()
  }
}
