import { CheckSheet } from '@/domain/checkSheet/entity'
import { canCreateCheckSheetWithName } from '@/domain/checkSheet/specification'
import { CheckSheetRun as CheckSheetRunEntity } from '@/domain/checkSheetRun/entity'
import { CheckSheetStage as CheckSheetStageEntity } from '@/domain/checkSheetStage/entity'
import { User } from '@/domain/user/entity'
import { httpStatus } from '@/http/status'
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
import type { UserRepository } from '@/repositories/user'
import type { UserListRow, UserRow } from '@/repositories/user/types'
import { CheckSheetCreateInputError } from './errors'
import type {
  CheckSheetAdminCandidate,
  CheckSheetCreateInput,
  CheckSheetListItem,
  CheckSheetPageItem,
  CheckSheetRunListItem,
  CheckSheetRunListPage,
  CheckSheetRunPage,
} from './types'

/** 各設問に選択肢と全工程の回答欄を用意し、保存済みの回答を初期値にする。 */
function toPageItems(
  itemRecords: CheckSheetItem[],
  optionRecords: CheckSheetOption[],
  stageRecords: CheckSheetStage[],
  answerRecords: CheckSheetStageAnswer[],
): CheckSheetPageItem[] {
  const answersByStage: Map<string, CheckSheetStageAnswer[]> = Map.groupBy(
    answerRecords,
    (record) => record.stageId,
  )
  const optionsByQuestion: Map<string, CheckSheetOption[]> = Map.groupBy(
    optionRecords,
    (record) => record.questionId,
  )

  const pageItems: CheckSheetPageItem[] = itemRecords.map(
    ({ id, label, type, answerType, required }) => {
      const pageOptions: CheckSheetPageItem['options'] = (optionsByQuestion.get(id) ?? []).map(
        ({ id: optionId, label: optionLabel, commentMode }) => {
          const pageOption: CheckSheetPageItem['options'][number] = {
            id: optionId,
            label: optionLabel,
            commentMode,
          }
          return pageOption
        },
      )
      const itemStages: CheckSheetPageItem['stages'] =
        type === 'QUESTION'
          ? stageRecords.map(({ id: stageId, name }) => {
              const answerRecord: CheckSheetStageAnswer | undefined = answersByStage
                .get(stageId)
                ?.find((record) => record.questionId === id)
              const stage: CheckSheetPageItem['stages'][number] = {
                id: stageId,
                name,
                selectedOptionId: answerRecord?.selectedOptionId ?? null,
                text: answerRecord?.text ?? null,
              }
              return stage
            })
          : []
      const pageItem: CheckSheetPageItem = {
        id,
        label,
        type,
        answerType,
        required,
        options: pageOptions,
        stages: itemStages,
      }
      return pageItem
    },
  )
  return pageItems
}

export interface CheckSheetService {
  /** チェックシート本体の一覧を作成日時の新しい順で返す。 */
  getSheetList(): Promise<CheckSheetListItem[]>

  /** 作成フォームで選べるチェックシート管理者の候補を返す。 */
  getSheetAdminCandidates(): Promise<CheckSheetAdminCandidate[]>

  /** チェックシート本体と最初の管理者を登録する。 */
  createSheet(input: CheckSheetCreateInput, creatorId: string): Promise<void>

  /** 指定したシートの実行一覧を返す。該当するシートがなければ `null`。 */
  getRunList(checkSheetId: string): Promise<CheckSheetRunListPage | null>

  /**
   * 実行情報と直下の項目を、選択肢や工程ごとの回答欄の初期値とともにまとめる。
   * @param runId 表示する実行 ID。
   * @param nodeId 表示する階層の親項目 ID。省略するとシート直下を表示する。
   * @returns 画面に渡すデータ。実行が存在しないか、直下に項目がなければ `null`。
   */
  getRunPage(runId: string, nodeId?: string): Promise<CheckSheetRunPage | null>
}

/** チェックシートの作成と、一覧・実行画面のデータ取得を組み立てる。 */
export function createCheckSheetService(
  repository: CheckSheetRepository,
  writeRepository: CheckSheetWriteRepository,
  userRepository: UserRepository,
): CheckSheetService {
  const service: CheckSheetService = {
    async getSheetList(): Promise<CheckSheetListItem[]> {
      const sheetRecords: CheckSheetListRow[] = await repository.findSheets()
      const sheets: CheckSheetListItem[] = sheetRecords.map(({ id, name, description }) => {
        const sheet: CheckSheetListItem = { id, name, description }
        return sheet
      })
      return sheets
    },

    async getSheetAdminCandidates(): Promise<CheckSheetAdminCandidate[]> {
      const userRecords: UserListRow[] = await userRepository.findActiveUsers()
      const candidates: CheckSheetAdminCandidate[] = userRecords.map(
        ({ id, name, employeeCode }) => {
          const candidate: CheckSheetAdminCandidate = { id, name, employeeCode }
          return candidate
        },
      )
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
          httpStatus.conflict,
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

    async getRunList(checkSheetId: string): Promise<CheckSheetRunListPage | null> {
      const sheetName: string | null = await repository.findSheetName(checkSheetId)
      if (sheetName === null) {
        return null
      }

      const runRecords: CheckSheetRunListRow[] = await repository.findRuns(checkSheetId)
      const runs: CheckSheetRunListItem[] = runRecords.map(
        ({ id, dispatchName, targetName, status }) => {
          const run: CheckSheetRunListItem = { id, dispatchName, targetName, status }
          return run
        },
      )
      const page: CheckSheetRunListPage = { sheetName, runs }
      return page
    },

    async getRunPage(runId: string, nodeId?: string): Promise<CheckSheetRunPage | null> {
      // 実行情報と、表示する階層の直下にある項目を取得する。
      const runRecord: CheckSheetRun | null = await repository.findRun(runId)
      if (!runRecord) {
        return null
      }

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

      // セレクトの選択肢を作り、ひとまず先頭の工程を初期表示に使う。
      const stageRecords: CheckSheetStage[] = hasQuestions ? await repository.findStages(runId) : []
      const pageStages: { id: string; name: string }[] = stageRecords.map(({ id, name }) => ({
        id,
        name,
      }))
      const initialStageId: string | null = pageStages[0]?.id ?? null

      // 実行の状態と期限から、編集できる工程を判定する。
      const stageEntities: CheckSheetStageEntity[] = stageRecords.map(
        ({ id, status }) => new CheckSheetStageEntity(id, status),
      )
      const runEntity: CheckSheetRunEntity = new CheckSheetRunEntity(runId, {
        status: runRecord.status,
        dueAt: runRecord.dueAt,
        stages: stageEntities,
      })
      const now: Date = new Date()
      const editableStageIds: string[] = runEntity.getEditableStageIds(now)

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
        upNodeId: firstItemRecord.parentParentId,
        stages: pageStages,
        initialStageId,
        editableStageIds,
        items: pageItems,
      }

      return page
    },
  }

  return service
}
