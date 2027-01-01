import { CheckSheetAccess } from '@/domain/checkSheetAccess/entity'
import type { CheckSheetAccessRepository } from '@/repositories/checkSheetAccess'
import type { AccessUser, CheckSheetAccessInput } from './types'

export interface CheckSheetAccessService {
  /** 指定範囲の担当・管理関係を集め、ユーザーの操作範囲を返す。 */
  getAccess(user: AccessUser, input?: CheckSheetAccessInput): Promise<CheckSheetAccess>
}

/** リポジトリからアクセス判定に必要な情報を取得するServiceを組み立てる。 */
export function createCheckSheetAccessService(
  repository: CheckSheetAccessRepository,
): CheckSheetAccessService {
  return {
    async getAccess(
      user: AccessUser,
      input: CheckSheetAccessInput = {},
    ): Promise<CheckSheetAccess> {
      const [runRecords, managedSheetIds] = await Promise.all([
        repository.findRunAccess(user.id, input),
        repository.findManagedSheetIds(user.id, input.checkSheetId),
      ])
      return new CheckSheetAccess(user.role, new Set(managedSheetIds), runRecords)
    },
  }
}
