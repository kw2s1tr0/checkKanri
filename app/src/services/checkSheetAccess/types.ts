import type { AccessRole } from '@/domain/checkSheetAccess/types'

export type AccessUser = { id: string; role: AccessRole }

export type CheckSheetAccessInput = {
  runId?: string
  checkSheetId?: string
}
