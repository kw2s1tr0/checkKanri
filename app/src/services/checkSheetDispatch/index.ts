import { HTTPException } from 'hono/http-exception'
import { CheckSheetAccess } from '@/domain/checkSheetAccess/entity'
import type { AccessUser } from '@/domain/checkSheetAccess/types'
import {
  getAvailableRoleIds,
  getDispatchCreationError,
  getDispatchTargets,
} from '@/domain/checkSheetDispatch/specification'
import type { DispatchTarget } from '@/domain/checkSheetDispatch/types'
import { HttpStatus } from '@/http/status'
import type { CheckSheetRepository } from '@/repositories/checkSheet'
import type { CheckSheetAccessRepository } from '@/repositories/checkSheetAccess'
import type { CheckSheetDispatchRepository } from '@/repositories/checkSheetDispatch'
import type { DispatchInsertRecord } from '@/repositories/checkSheetDispatch/types'
import type { UserRepository } from '@/repositories/user'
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
  accessRepository: CheckSheetAccessRepository,
): CheckSheetDispatchService {
  /** 対象と操作権限を確認し、フォームの候補を取得する。 */
  async function getCreatePage(
    checkSheetId: string,
    user: AccessUser,
  ): Promise<DispatchCreatePage> {
    const sheetName: string | null = await checkSheetRepository.findSheetName(checkSheetId)
    if (sheetName === null) {
      throw new HTTPException(HttpStatus.NotFound)
    }

    // 配布権限の判定に使う、対象シートの管理関係だけを取得する。
    const managedSheetIds: string[] = await accessRepository.findManagedSheetIds(
      user.id,
      checkSheetId,
    )
    const authorization: CheckSheetAccess = new CheckSheetAccess(
      user.role,
      new Set(managedSheetIds),
      [],
    )
    if (!authorization.canDispatch(checkSheetId)) {
      throw new HTTPException(HttpStatus.Forbidden)
    }

    // 配布先と工程の担当者を選ぶための候補を取得する。
    const [userRecords, organizationRecords, roleRecords] = await Promise.all([
      userRepository.findActiveUsers(),
      dispatchRepository.findOrganizations(),
      dispatchRepository.findRoles(),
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

      // 開始・締切、設問、担当工程が配布の条件を満たすかを確認する。
      const now: Date = new Date()
      const invalidDefinition: string | null = getDispatchCreationError(input, now)
      if (invalidDefinition !== null) {
        throw new DispatchInputError(invalidDefinition)
      }

      // 各工程に送信された個人・組織・役職が、現在も選択できるかを確認する。
      const userIds: Set<string> = new Set(page.users.map(({ id }) => id))
      const organizationIds: Set<string> = new Set(page.organizations.map(({ id }) => id))
      const rolesByOrganization: Map<string, string[]> = new Map(
        page.organizations.map(({ id, roleIds }) => [id, roleIds]),
      )
      const firstAssignee = input.stages[0]?.assignee
      const targetRoleIds: Set<string> = getAvailableRoleIds(
        rolesByOrganization,
        firstAssignee?.type === 'ORGANIZATION' ? firstAssignee.organizationIds : [],
      )
      const invalidStage: boolean = input.stages.some(({ assignee }) => {
        switch (assignee.type) {
          case 'USER':
            return assignee.userIds.some((id) => !userIds.has(id))
          case 'ORGANIZATION':
            return (
              assignee.organizationIds.some((id) => !organizationIds.has(id)) ||
              (assignee.roleId !== null &&
                !getAvailableRoleIds(rolesByOrganization, assignee.organizationIds).has(
                  assignee.roleId,
                ))
            )
          case 'TARGET_ORG_ROLE':
            return !targetRoleIds.has(assignee.roleId)
          default:
            return true
        }
      })
      if (invalidStage) {
        // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
        throw new DispatchInputError('配布先と工程の担当者を選び直してください。')
      }

      const targets: DispatchTarget[] = getDispatchTargets(input.stages)
      const dispatchRecord: DispatchInsertRecord = {
        ...input,
        targets,
        startsAt: input.startsAt ?? now,
        checkSheetId,
        creatorId: user.id,
      }
      await dispatchRepository.create(dispatchRecord)
    },
  }
}
