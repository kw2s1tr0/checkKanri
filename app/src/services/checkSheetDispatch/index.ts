import { getDispatchCreationError } from '@/domain/checkSheetDispatch/specification'
import type { CheckSheetRepository } from '@/repositories/checkSheet'
import type { CheckSheetDispatchRepository } from '@/repositories/checkSheetDispatch'
import type { DispatchInsertRecord } from '@/repositories/checkSheetDispatch/types'
import type { UserRepository } from '@/repositories/user'
import { DispatchCreateResult, type DispatchCreateInput, type DispatchCreateOutcome, type DispatchCreatePage } from './types'

export interface CheckSheetDispatchService {
  /** 配布フォームに必要なシート名と選択肢を返す。 */
  getCreatePage(checkSheetId: string): Promise<DispatchCreatePage | null>

  /** 配布の構成と参照先を確認し、対象ごとの実行を登録する。 */
  create(checkSheetId: string, input: DispatchCreateInput, creatorId: string): Promise<DispatchCreateOutcome>
}

export function createCheckSheetDispatchService(
  sheets: CheckSheetRepository,
  dispatches: CheckSheetDispatchRepository,
  users: UserRepository,
): CheckSheetDispatchService {
  async function getCreatePage(checkSheetId: string): Promise<DispatchCreatePage | null> {
    const sheetName: string | null = await sheets.findSheetName(checkSheetId)
    if (sheetName === null) {
      return null
    }
    const [activeUsers, organizations, roles] = await Promise.all([
      users.findActiveUsers(), dispatches.findMasterChoices('STORE'), dispatches.findMasterChoices('ROLE'),
    ])
    const page: DispatchCreatePage = { sheetName, users: activeUsers, organizations, roles }
    return page
  }

  return {
    getCreatePage,

    async create(checkSheetId: string, input: DispatchCreateInput, creatorId: string): Promise<DispatchCreateOutcome> {
      const page: DispatchCreatePage | null = await getCreatePage(checkSheetId)
      if (page === null) {
        return { result: DispatchCreateResult.SheetNotFound }
      }

      const now: Date = new Date()
      const invalidDefinition: string | null = getDispatchCreationError(input, now)
      if (invalidDefinition !== null) {
        return { result: DispatchCreateResult.Invalid, message: invalidDefinition }
      }

      const userIds: Set<string> = new Set(page.users.map(({ id }) => id))
      const organizationIds: Set<string> = new Set(page.organizations.map(({ id }) => id))
      const roleIds: Set<string> = new Set(page.roles.map(({ id }) => id))
      const invalidTarget: boolean = input.targets.some(({ type, id }) => !(type === 'USER' ? userIds : organizationIds).has(id))
      const invalidStage: boolean = input.stages.some(({ roleId, memberIds }) =>
        roleId === null ? memberIds.some((id) => !userIds.has(id)) : !roleIds.has(roleId))
      if (invalidTarget || invalidStage) {
        return { result: DispatchCreateResult.Invalid, message: '配布先と工程の担当者を選び直してください。' }
      }

      const record: DispatchInsertRecord = { ...input, checkSheetId, creatorId }
      await dispatches.create(record, now)
      return { result: DispatchCreateResult.Created }
    },
  }
}
