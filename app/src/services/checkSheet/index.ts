import type { CheckSheetItem, CheckSheetOption, CheckSheetRepository, CheckSheetRun } from '@/repositories/checkSheet/types'
import type { CheckSheetPageItem, CheckSheetRunPage, CheckSheetService } from './types'

export function createCheckSheetService(repository: CheckSheetRepository): CheckSheetService {
  const service: CheckSheetService = {
    async getRunPage(runId: string, nodeId?: string): Promise<CheckSheetRunPage | null> {
      const run: CheckSheetRun | null = await repository.findRun(runId)
      if (!run) {
        return null
      }

      const items: CheckSheetItem[] = await repository.findItems(runId, nodeId)
      const [firstItem] = items
      if (!firstItem) {
        return null
      }

      const questionIds: string[] = items.filter((item) => item.answerType === 'SINGLE_CHOICE').map((item) => item.id)
      const options: CheckSheetOption[] = questionIds.length > 0 ? await repository.findOptions(runId, questionIds) : []
      const optionsByQuestion: Map<string, CheckSheetOption[]> = Map.groupBy(options, (option) => option.questionId)
      const pageItems: CheckSheetPageItem[] = items.map(({ id, label, type, answerType, required }) => {
        const pageOptions: CheckSheetPageItem['options'] = (optionsByQuestion.get(id) ?? []).map(
          ({ id, label, commentMode }) => {
            const pageOption: CheckSheetPageItem['options'][number] = { id, label, commentMode }
            return pageOption
          },
        )
        const pageItem: CheckSheetPageItem = { id, label, type, answerType, required, options: pageOptions }
        return pageItem
      })

      const page: CheckSheetRunPage = {
        sheetName: run.sheetName,
        dispatchName: run.dispatchName,
        versionNumber: run.versionNumber,
        upNodeId: firstItem.parentParentId,
        items: pageItems,
      }

      return page
    },
  }

  return service
}
