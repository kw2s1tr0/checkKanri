import { HTTPException } from 'hono/http-exception'
import type { CheckSheetAccess } from '@/domain/checkSheetAccess/entity'
import { getDispatchCreationError } from '@/domain/checkSheetDispatch/specification'
import { httpStatus } from '@/http/status'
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

/** 配布フォームの用意と配布の登録に使うServiceを組み立てる。 */
export function createCheckSheetDispatchService(
  checkSheetRepository: CheckSheetRepository,
  dispatchRepository: CheckSheetDispatchRepository,
  userRepository: UserRepository,
  accessService: CheckSheetAccessService,
): CheckSheetDispatchService {
  /** 対象と操作権限を確認し、フォームの候補を取得する。 */
  async function getCreatePage(
    checkSheetId: string,
    user: AccessUser,
  ): Promise<DispatchCreatePage> {
    const sheetName: string | null = await checkSheetRepository.findSheetName(checkSheetId)
    if (sheetName === null) {
      throw new HTTPException(httpStatus.notFound)
    }

    const authorization: CheckSheetAccess = await accessService.getAccess(user, { checkSheetId })
    if (!authorization.canDispatch(checkSheetId)) {
      throw new HTTPException(httpStatus.forbidden)
    }

    // 配布先と工程の担当者を選ぶための候補を取得する。
    const [userRecords, organizationRecords, roleRecords] = await Promise.all([
      userRepository.findActiveUsers(),
      dispatchRepository.findMasterChoices('STORE'),
      dispatchRepository.findMasterChoices('ROLE'),
    ])
    const page: DispatchCreatePage = {
      sheetName,
      users: userRecords,
      organizations: organizationRecords,
      roles: roleRecords,
    }
    return page
  }

  return {
    getCreatePage,

    async create(
      checkSheetId: string,
      input: DispatchCreateInput,
      user: AccessUser,
    ): Promise<void> {
      const page: DispatchCreatePage = await getCreatePage(checkSheetId, user)

      // 締切、設問、担当工程が配布の条件を満たすかを確認する。
      const now: Date = new Date()
      const invalidDefinition: string | null = getDispatchCreationError(input, now)
      if (invalidDefinition !== null) {
        throw new DispatchInputError(invalidDefinition)
      }

      // フォームで送信された配布先と担当者が、現在も選択できるかを確認する。
      const userIds: Set<string> = new Set(page.users.map(({ id }) => id))
      const organizationIds: Set<string> = new Set(page.organizations.map(({ id }) => id))
      const roleIds: Set<string> = new Set(page.roles.map(({ id }) => id))
      const invalidTarget: boolean = input.targets.some(
        ({ type, id }) => !(type === 'USER' ? userIds : organizationIds).has(id),
      )
      const invalidStage: boolean = input.stages.some(({ roleId, memberIds }) =>
        roleId === null ? memberIds.some((id) => !userIds.has(id)) : !roleIds.has(roleId),
      )
      if (invalidTarget || invalidStage) {
        // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
        throw new DispatchInputError('配布先と工程の担当者を選び直してください。')
      }

      const dispatchRecord: DispatchInsertRecord = { ...input, checkSheetId, creatorId: user.id }
      await dispatchRepository.create(dispatchRecord, now)
    },
  }
}
