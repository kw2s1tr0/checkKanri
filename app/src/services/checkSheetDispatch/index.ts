import { HTTPException } from 'hono/http-exception'
import type { CheckSheetAccess } from '@/domain/checkSheetAccess/entity'
import { getDispatchCreationError } from '@/domain/checkSheetDispatch/specification'
import type { CheckSheetRepository } from '@/repositories/checkSheet'
import type { CheckSheetDispatchRepository } from '@/repositories/checkSheetDispatch'
import type { DispatchInsertRecord } from '@/repositories/checkSheetDispatch/types'
import type { UserRepository } from '@/repositories/user'
import type { CheckSheetAccessService } from '@/services/checkSheetAccess'
import type { AccessUser } from '@/services/checkSheetAccess/types'
import { DispatchInputError } from './errors'
import type { DispatchCreateInput, DispatchCreatePage } from './types'

export interface CheckSheetDispatchService {
  /** 配布権限を確認し、フォームに必要なシート名と選択肢を返す。 */
  getCreatePage(checkSheetId: string, user: AccessUser): Promise<DispatchCreatePage>

  /** 配布内容と権限を確認し、対象ごとの実行を登録する。 */
  create(checkSheetId: string, input: DispatchCreateInput, user: AccessUser): Promise<void>
}

export function createCheckSheetDispatchService(
  checkSheetRepository: CheckSheetRepository,
  dispatchRepository: CheckSheetDispatchRepository,
  userRepository: UserRepository,
  accessService: CheckSheetAccessService,
): CheckSheetDispatchService {
  async function getCreatePage(checkSheetId: string, user: AccessUser): Promise<DispatchCreatePage> {
    const sheetName: string | null = await checkSheetRepository.findSheetName(checkSheetId)
    if (sheetName === null) {
      throw new HTTPException(404)
    }

    const authorization: CheckSheetAccess = await accessService.getAccess(user, { checkSheetId })
    if (!authorization.canDispatch(checkSheetId)) {
      throw new HTTPException(403)
    }

    const [userRecords, organizationRecords, roleRecords] = await Promise.all([
      userRepository.findActiveUsers(), dispatchRepository.findMasterChoices('STORE'), dispatchRepository.findMasterChoices('ROLE'),
    ])
    const page: DispatchCreatePage = { sheetName, users: userRecords, organizations: organizationRecords, roles: roleRecords }
    return page
  }

  return {
    getCreatePage,

    async create(checkSheetId: string, input: DispatchCreateInput, user: AccessUser): Promise<void> {
      const page: DispatchCreatePage = await getCreatePage(checkSheetId, user)

      const now: Date = new Date()
      const invalidDefinition: string | null = getDispatchCreationError(input, now)
      if (invalidDefinition !== null) {
        throw new DispatchInputError(invalidDefinition)
      }

      const userIds: Set<string> = new Set(page.users.map(({ id }) => id))
      const organizationIds: Set<string> = new Set(page.organizations.map(({ id }) => id))
      const roleIds: Set<string> = new Set(page.roles.map(({ id }) => id))
      const invalidTarget: boolean = input.targets.some(({ type, id }) => !(type === 'USER' ? userIds : organizationIds).has(id))
      const invalidStage: boolean = input.stages.some(({ roleId, memberIds }) =>
        roleId === null ? memberIds.some((id) => !userIds.has(id)) : !roleIds.has(roleId))
      if (invalidTarget || invalidStage) {
        throw new DispatchInputError('配布先と工程の担当者を選び直してください。')
      }

      const dispatchRecord: DispatchInsertRecord = { ...input, checkSheetId, creatorId: user.id }
      await dispatchRepository.create(dispatchRecord, now)
    },
  }
}
