import { CheckSheet } from '@/domain/checkSheet/entity'
import { canCreateCheckSheetWithName } from '@/domain/checkSheet/specification'
import { CheckSheetAccess } from '@/domain/checkSheetAccess/entity'
import type { AccessUser } from '@/domain/checkSheetAccess/types'
import { CheckSheetRun as CheckSheetRunEntity } from '@/domain/checkSheetRun/entity'
import { CheckSheetStage as CheckSheetStageEntity } from '@/domain/checkSheetStage/entity'
import { User } from '@/domain/user/entity'
import { HttpStatus } from '@/http/status'
import type { CheckSheetRepository, CheckSheetWriteRepository } from '@/repositories/checkSheet'
import type {
  CheckSheetInsert,
  CheckSheetItem,
  CheckSheetListRow,
  CheckSheetOption,
  CheckSheetRun,
  CheckSheetRunListRow,
  CheckSheetStage,
  CheckSheetStageAnswer,
} from '@/repositories/checkSheet/types'
import type { CheckSheetAccessRepository } from '@/repositories/checkSheetAccess'
import type { RunAccessQuery, RunAccessRecord } from '@/repositories/checkSheetAccess/types'
import type { UserRepository } from '@/repositories/user'
import type { UserListRow, UserRow } from '@/repositories/user/types'
import { CheckSheetCreateInputError } from './errors'
import { toPageItems } from './pageItems'
import type {
  CheckSheetAdminCandidate,
  CheckSheetCreateInput,
  CheckSheetListItem,
  CheckSheetListPage,
  CheckSheetPageItem,
  CheckSheetRunListItem,
  CheckSheetRunListPage,
  CheckSheetRunPage,
} from './types'

/** 閲覧の判定に使う配布先・工程担当・管理シートの情報を取得する。 */
async function getAccess(
  accessRepository: CheckSheetAccessRepository,
  user: AccessUser,
  query: RunAccessQuery = {},
): Promise<CheckSheetAccess> {
  const [runRecords, managedSheetIds]: [RunAccessRecord[], string[]] = await Promise.all([
    accessRepository.findRunAccess(user.id, query),
    accessRepository.findManagedSheetIds(user.id, query.checkSheetId),
  ])
  return new CheckSheetAccess(user.role, new Set(managedSheetIds), runRecords)
}

/** 閲覧可能な実行の指定階層を、本人が編集できる工程と保存済み回答とともに返す。 */
async function loadRunPage(
  repository: CheckSheetRepository,
  accessRepository: CheckSheetAccessRepository,
  user: AccessUser,
  { runId, nodeId }: { runId: string; nodeId?: string },
): Promise<CheckSheetRunPage | null> {
  // 実行と対象シートの管理関係を取得し、閲覧できるか確認する。
  const runRecord: CheckSheetRun | null = await repository.findRun(runId)
  if (!runRecord) {
    return null
  }

  const authorization: CheckSheetAccess = await getAccess(accessRepository, user, {
    runId,
    checkSheetId: runRecord.checkSheetId,
  })
  if (!authorization.canViewRun(runId)) {
    return null
  }

  // 表示する階層の直下にある項目を取得する。
  const itemRecords: CheckSheetItem[] = await repository.findItems(runId, nodeId)
  const [firstItemRecord] = itemRecords
  if (!firstItemRecord) {
    return null
  }

  // この階層の設問に対する保存済み回答を取得する。
  const questionIds: string[] = itemRecords
    .filter((record) => record.type === 'QUESTION')
    .map((record) => record.id)
  const hasQuestions: boolean = questionIds.length > 0
  const answerRecords: CheckSheetStageAnswer[] = hasQuestions
    ? await repository.findStageAnswers(runId, questionIds)
    : []

  // セレクトの選択肢になる工程を取得する。
  const stageRecords: CheckSheetStage[] = hasQuestions ? await repository.findStages(runId) : []
  const pageStages: { id: string; name: string }[] = stageRecords.map(({ id, name }) => ({
    id,
    name,
  }))

  // 実行の状態と期限で編集可能な工程を判定し、本人の担当工程に絞る。
  const stageEntities: CheckSheetStageEntity[] = stageRecords.map(
    ({ id, status }) => new CheckSheetStageEntity(id, status),
  )
  const runEntity: CheckSheetRunEntity = new CheckSheetRunEntity(runId, {
    status: runRecord.status,
    startsAt: runRecord.startsAt,
    dueAt: runRecord.dueAt,
    stages: stageEntities,
  })
  const now: Date = new Date()
  const editableStageIds: string[] = authorization.editableStages(
    runId,
    runEntity.getEditableStageIds(now),
  )
  const initialStageId: string | null = editableStageIds[0] ?? pageStages[0]?.id ?? null

  // この階層の選択肢を取得し、設問と保存済み回答を画面用にまとめる。
  const optionRecords: CheckSheetOption[] = hasQuestions
    ? await repository.findOptions(runEntity.id, questionIds)
    : []

  const pageItems: CheckSheetPageItem[] = toPageItems(
    itemRecords,
    optionRecords,
    stageRecords,
    answerRecords,
  )

  // シート情報と上の階層へのリンクに使う ID を合わせて画面に渡す。
  const page: CheckSheetRunPage = {
    checkSheetId: runRecord.checkSheetId,
    sheetName: runRecord.sheetName,
    dispatchName: runRecord.dispatchName,
    startsAt: runRecord.startsAt,
    dueAt: runRecord.dueAt,
    upNodeId: firstItemRecord.parentParentId,
    stages: pageStages,
    initialStageId,
    editableStageIds,
    items: pageItems,
  }

  return page
}

export interface CheckSheetService {
  /** 閲覧できるシートの一覧と、作成ボタンを表示できるかを返す。 */
  getSheetList(user: AccessUser): Promise<CheckSheetListPage>

  /** 作成フォームで選べるチェックシート管理者の候補を返す。 */
  getSheetAdminCandidates(): Promise<CheckSheetAdminCandidate[]>

  /** チェックシート本体と最初の管理者を登録する。 */
  createSheet(input: CheckSheetCreateInput, creatorId: string): Promise<void>

  /** 指定したシートの閲覧できる実行一覧を返す。シートを閲覧できなければ `null`。 */
  getRunList(user: AccessUser, checkSheetId: string): Promise<CheckSheetRunListPage | null>

  /**
   * 実行情報と直下の項目を、選択肢や工程ごとの回答欄の初期値とともにまとめる。
   * @param user 閲覧するユーザー。
   * @param runId 表示する実行 ID。
   * @param nodeId 表示する階層の親項目 ID。省略するとシート直下を表示する。
   * @returns 画面に渡すデータ。実行を閲覧できないか、直下に項目がなければ `null`。
   */
  getRunPage(user: AccessUser, runId: string, nodeId?: string): Promise<CheckSheetRunPage | null>
}

/** チェックシートの作成と、一覧・実行画面のデータ取得を組み立てる。 */
export function createCheckSheetService(
  repository: CheckSheetRepository,
  writeRepository: CheckSheetWriteRepository,
  userRepository: UserRepository,
  accessRepository: CheckSheetAccessRepository,
): CheckSheetService {
  return {
    async getSheetList(user: AccessUser): Promise<CheckSheetListPage> {
      const [sheetRecords, authorization]: [CheckSheetListRow[], CheckSheetAccess] =
        await Promise.all([repository.findSheets(), getAccess(accessRepository, user)])
      const sheets: CheckSheetListItem[] = sheetRecords.filter(({ id }) =>
        authorization.canViewSheet(id),
      )
      const page: CheckSheetListPage = { sheets, canCreate: authorization.canCreateSheet() }
      return page
    },

    async getSheetAdminCandidates(): Promise<CheckSheetAdminCandidate[]> {
      const userRecords: UserListRow[] = await userRepository.findActiveUsers()
      const candidates: CheckSheetAdminCandidate[] = userRecords
      return candidates
    },

    async createSheet(
      { name, description, adminUserId }: CheckSheetCreateInput,
      creatorId: string,
    ): Promise<void> {
      // 同名のシートがあればフォームにエラーを返す。
      const canCreate: boolean = await canCreateCheckSheetWithName(name, repository)
      if (!canCreate) {
        throw new CheckSheetCreateInputError(
          // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
          '同じ名前のチェックシートが既にあります。',
          HttpStatus.Conflict,
        )
      }

      // 初期管理者には登録済みのユーザーを指定する。
      const adminUserRecord: UserRow | null = await userRepository.findById(adminUserId)
      if (adminUserRecord === null) {
        // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
        throw new CheckSheetCreateInputError('選択したユーザーは管理者に設定できません。')
      }

      // チェックシートと初期管理者の割り当てをまとめて登録する。
      const adminUser: User = new User(adminUserRecord)
      const sheet: CheckSheet = new CheckSheet(name, description || null, adminUser)
      const sheetRecord: CheckSheetInsert = {
        name: sheet.name,
        description: sheet.description,
        adminUserId: sheet.adminUserId,
        creatorId,
      }
      const saved: boolean = await writeRepository.createSheet(sheetRecord)
      if (!saved) {
        // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
        throw new Error('チェックシートを保存できませんでした。')
      }
    },

    async getRunList(
      user: AccessUser,
      checkSheetId: string,
    ): Promise<CheckSheetRunListPage | null> {
      const authorization: CheckSheetAccess = await getAccess(accessRepository, user, {
        checkSheetId,
      })
      if (!authorization.canViewSheet(checkSheetId)) {
        return null
      }

      const sheetName: string | null = await repository.findSheetName(checkSheetId)
      if (sheetName === null) {
        return null
      }

      const runRecords: CheckSheetRunListRow[] = await repository.findRuns(checkSheetId)
      const now: Date = new Date()
      const runs: CheckSheetRunListItem[] = runRecords
        .filter(({ id }) => authorization.canViewRun(id))
        .map(
          ({ id, dispatchName, targetName, status, startsAt }): CheckSheetRunListItem => ({
            id,
            dispatchName,
            targetName,
            status: CheckSheetRunEntity.getStatusAt({ status, startsAt }, now),
          }),
        )
      const canDispatch: boolean = authorization.canDispatch(checkSheetId)
      const page: CheckSheetRunListPage = { sheetName, runs, canDispatch }
      return page
    },

    getRunPage: (user, runId, nodeId): Promise<CheckSheetRunPage | null> =>
      loadRunPage(repository, accessRepository, user, { runId, nodeId }),
  }
}
