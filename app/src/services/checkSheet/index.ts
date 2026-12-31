import { CheckSheet } from '@/domain/checkSheet/entity'
import { canCreateCheckSheetWithName } from '@/domain/checkSheet/specification'
import { CheckSheetRun as CheckSheetRunEntity } from '@/domain/checkSheetRun/entity'
import { CheckSheetStage as CheckSheetStageEntity } from '@/domain/checkSheetStage/entity'
import { User } from '@/domain/user/entity'
import type { CheckSheetRepository, CheckSheetWriteRepository } from '@/repositories/checkSheet'
import type { CheckSheetInsert, CheckSheetItem, CheckSheetListRow, CheckSheetOption, CheckSheetRun, CheckSheetRunListRow, CheckSheetStage, CheckSheetStageAnswer } from '@/repositories/checkSheet/types'
import type { UserRepository } from '@/repositories/user'
import type { UserListRow, UserRow } from '@/repositories/user/types'
import { CheckSheetCreateResult, type CheckSheetAdminCandidate, type CheckSheetCreateInput, type CheckSheetListItem, type CheckSheetPageItem, type CheckSheetRunListItem, type CheckSheetRunListPage, type CheckSheetRunPage } from './types'

export interface CheckSheetService {
  /** チェックシート本体の一覧を作成日時の新しい順で返す。 */
  getSheetList(): Promise<CheckSheetListItem[]>

  /** 作成フォームで選べるチェックシート管理者の候補を返す。 */
  getSheetAdminCandidates(): Promise<CheckSheetAdminCandidate[]>

  /** チェックシート本体と最初の管理者を登録する。 */
  createSheet(input: CheckSheetCreateInput, creatorId: string): Promise<CheckSheetCreateResult>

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

export function createCheckSheetService(
  repository: CheckSheetRepository,
  writeRepository: CheckSheetWriteRepository,
  userRepository: UserRepository,
): CheckSheetService {
  const service: CheckSheetService = {
    async getSheetList(): Promise<CheckSheetListItem[]> {
      const rows: CheckSheetListRow[] = await repository.findSheets()
      const sheets: CheckSheetListItem[] = rows.map(({ id, name, description }) => {
        const sheet: CheckSheetListItem = { id, name, description }
        return sheet
      })
      return sheets
    },

    async getSheetAdminCandidates(): Promise<CheckSheetAdminCandidate[]> {
      const rows: UserListRow[] = await userRepository.findActiveUsers()
      const candidates: CheckSheetAdminCandidate[] = rows.map(({ id, name, employeeCode }) => {
        const candidate: CheckSheetAdminCandidate = { id, name, employeeCode }
        return candidate
      })
      return candidates
    },

    async createSheet({ name, description, adminUserId }: CheckSheetCreateInput, creatorId: string): Promise<CheckSheetCreateResult> {
      const canCreate: boolean = await canCreateCheckSheetWithName(name, repository)
      if (!canCreate) {
        return CheckSheetCreateResult.NameTaken
      }

      const adminUserRow: UserRow | null = await userRepository.findById(adminUserId)
      if (adminUserRow === null) {
        return CheckSheetCreateResult.InvalidAdmin
      }

      const adminUser: User = new User(adminUserRow)
      const sheet: CheckSheet = new CheckSheet(name, description || null, adminUser)
      const input: CheckSheetInsert = {
        name: sheet.name,
        description: sheet.description,
        adminUserId: sheet.adminUserId,
        creatorId,
      }
      const saved: boolean = await writeRepository.createSheet(input)
      if (!saved) {
        throw new Error('チェックシートを保存できませんでした。')
      }

      return CheckSheetCreateResult.Created
    },

    async getRunList(checkSheetId: string): Promise<CheckSheetRunListPage | null> {
      const sheetName: string | null = await repository.findSheetName(checkSheetId)
      if (sheetName === null) {
        return null
      }

      const rows: CheckSheetRunListRow[] = await repository.findRuns(checkSheetId)
      const runs: CheckSheetRunListItem[] = rows.map(({ id, dispatchName, targetName, status }) => {
        const run: CheckSheetRunListItem = { id, dispatchName, targetName, status }
        return run
      })
      const page: CheckSheetRunListPage = { sheetName, runs }
      return page
    },

    async getRunPage(runId: string, nodeId?: string): Promise<CheckSheetRunPage | null> {
      // 実行情報と、表示する階層の直下にある項目を取得する。
      const run: CheckSheetRun | null = await repository.findRun(runId)
      if (!run) {
        return null
      }

      const items: CheckSheetItem[] = await repository.findItems(runId, nodeId)
      const [firstItem] = items
      if (!firstItem) {
        return null
      }

      // この階層の設問に対する保存済み回答を取得する。
      const questionIds: string[] = items.filter((item) => item.type === 'QUESTION').map((item) => item.id)
      const hasQuestions: boolean = questionIds.length > 0
      const stageAnswers: CheckSheetStageAnswer[] = hasQuestions ? await repository.findStageAnswers(runId, questionIds) : []
      const answersByStage: Map<string, CheckSheetStageAnswer[]> = Map.groupBy(stageAnswers, (answer) => answer.stageId)

      // セレクトの選択肢を作り、ひとまず先頭の工程を初期表示に使う。
      const stages: CheckSheetStage[] = hasQuestions ? await repository.findStages(runId) : []
      const pageStages: { id: string; name: string }[] = stages.map(({ id, name }) => ({ id, name }))
      const initialStageId: string | null = pageStages[0]?.id ?? null

      const stageEntities: CheckSheetStageEntity[] = stages.map(({ id, status }) => new CheckSheetStageEntity(id, status))
      const runEntity: CheckSheetRunEntity = new CheckSheetRunEntity(runId, {
        status: run.status,
        dueAt: run.dueAt,
        stages: stageEntities,
      })
      const now: Date = new Date()
      const editableStageIds: string[] = runEntity.getEditableStageIds(now)

      // 選択肢を取得し、設問ごとにまとめる。
      const options: CheckSheetOption[] = hasQuestions ? await repository.findOptions(runEntity.id, questionIds) : []
      const optionsByQuestion: Map<string, CheckSheetOption[]> = Map.groupBy(options, (option) => option.questionId)

      // 各設問に選択肢と全工程の回答欄を用意し、保存済みの回答を初期値にする。
      const pageItems: CheckSheetPageItem[] = items.map(({ id, label, type, answerType, required }) => {
        const pageOptions: CheckSheetPageItem['options'] = (optionsByQuestion.get(id) ?? []).map(
          ({ id, label, commentMode }) => {
            const pageOption: CheckSheetPageItem['options'][number] = { id, label, commentMode }
            return pageOption
          },
        )
        const itemStages: CheckSheetPageItem['stages'] = type === 'QUESTION' ? stages.map(({ id: stageId, name }) => {
          const answer: CheckSheetStageAnswer | undefined = answersByStage.get(stageId)?.find((row) => row.questionId === id)
          const stage: CheckSheetPageItem['stages'][number] = {
            id: stageId,
            name,
            selectedOptionId: answer?.selectedOptionId ?? null,
            text: answer?.text ?? null,
          }
          return stage
        }) : []
        const pageItem: CheckSheetPageItem = { id, label, type, answerType, required, options: pageOptions, stages: itemStages }
        return pageItem
      })

      // シート情報と上の階層へのリンクに使う ID を合わせて画面に渡す。
      const page: CheckSheetRunPage = {
        checkSheetId: run.checkSheetId,
        sheetName: run.sheetName,
        dispatchName: run.dispatchName,
        upNodeId: firstItem.parentParentId,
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
