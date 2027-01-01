import type {
  CheckSheetItem,
  CheckSheetOption,
  CheckSheetStage,
  CheckSheetStageAnswer,
} from '@/repositories/checkSheet/types'
import type { CheckSheetPageItem } from './types'

/** 各設問に選択肢と全工程の回答欄を用意し、保存済みの回答を初期値にする。 */
export function toPageItems(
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

  const pageItems: CheckSheetPageItem[] = itemRecords.map(({ id, label, type, answerType }) => {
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
      options: pageOptions,
      stages: itemStages,
    }
    return pageItem
  })
  return pageItems
}
