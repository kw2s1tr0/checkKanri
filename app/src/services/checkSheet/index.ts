import * as answerEditingService from '@/domain/checkSheet/service'
import type { CheckSheetItem, CheckSheetOption, CheckSheetRepository, CheckSheetRun, CheckSheetRunListRow, CheckSheetStage, CheckSheetStageAnswer } from '@/repositories/checkSheet/types'
import type { CheckSheetPageItem, CheckSheetRunListItem, CheckSheetRunPage, CheckSheetService } from './types'

export function createCheckSheetService(repository: CheckSheetRepository): CheckSheetService {
  const service: CheckSheetService = {
    async getRunList(): Promise<CheckSheetRunListItem[]> {
      const rows: CheckSheetRunListRow[] = await repository.findRuns()
      const runs: CheckSheetRunListItem[] = rows.map(({ id, sheetName, dispatchName, targetName, status }) => {
        const run: CheckSheetRunListItem = { id, sheetName, dispatchName, targetName, status }
        return run
      })
      return runs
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

      const now: Date = new Date()
      const editableStageIds: string[] = answerEditingService.getEditableStageIds(run, stages, now)

      // 選択肢を取得し、設問ごとにまとめる。
      const options: CheckSheetOption[] = hasQuestions ? await repository.findOptions(runId, questionIds) : []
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
        sheetName: run.sheetName,
        dispatchName: run.dispatchName,
        versionNumber: run.versionNumber,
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
