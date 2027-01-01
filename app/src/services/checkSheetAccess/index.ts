import { CheckSheetAccess } from '@/domain/checkSheetAccess/entity'
import type { CheckSheetAccessRepository } from '@/repositories/checkSheetAccess'
import type { AccessUser, CheckSheetAccessInput } from './types'

export interface CheckSheetAccessService {
  getAccess(user: AccessUser, input?: CheckSheetAccessInput): Promise<CheckSheetAccess>
}

export function createCheckSheetAccessService(repository: CheckSheetAccessRepository): CheckSheetAccessService {
  return {
    async getAccess(user: AccessUser, input: CheckSheetAccessInput = {}): Promise<CheckSheetAccess> {
      const [runRecords, managedSheetIds] = await Promise.all([
        repository.findRunAccess(user.id, input), repository.findManagedSheetIds(user.id, input.checkSheetId),
      ])
      return new CheckSheetAccess(user.role, new Set(managedSheetIds), runRecords)
    },
  }
}
