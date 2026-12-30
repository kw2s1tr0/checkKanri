import type { Sql } from 'postgres'
import type { CheckSheetItem, CheckSheetOption, CheckSheetRepository, CheckSheetRun } from './types'

export function createCheckSheetRepository(db: Sql): CheckSheetRepository {
  return {
    async findRun(runId: string): Promise<CheckSheetRun | null> {
      const [run] = await db<[CheckSheetRun?]>`
        SELECT sheet.name AS "sheetName",
               dispatch.name AS "dispatchName",
               version.version_number AS "versionNumber"
        FROM check_sheet_runs AS run
        JOIN check_sheet_dispatches AS dispatch
          ON dispatch.tenant_id = run.tenant_id
          AND dispatch.check_sheet_version_id = run.check_sheet_version_id
          AND dispatch.id = run.dispatch_id
        JOIN check_sheet_versions AS version
          ON version.tenant_id = run.tenant_id
          AND version.id = run.check_sheet_version_id
        JOIN check_sheets AS sheet
          ON sheet.tenant_id = version.tenant_id
          AND sheet.id = version.check_sheet_id
        WHERE run.id = ${runId}
      `

      return run ?? null
    },

    async findItems(runId: string, parentId?: string): Promise<CheckSheetItem[]> {
      const rows = await db<CheckSheetItem[]>`
        SELECT item.id, item.question AS label, item.node_type AS type,
               item.answer_type AS "answerType", item.required,
               parent.parent_id AS "parentParentId"
        FROM check_sheet_runs AS run
        JOIN check_sheet_questions AS item
          ON item.tenant_id = run.tenant_id
          AND item.check_sheet_version_id = run.check_sheet_version_id
        LEFT JOIN check_sheet_questions AS parent
          ON parent.tenant_id = item.tenant_id
          AND parent.check_sheet_version_id = item.check_sheet_version_id
          AND parent.id = item.parent_id
        WHERE run.id = ${runId}
          AND item.parent_id IS NOT DISTINCT FROM ${parentId ?? null}
        ORDER BY item.display_order
      `

      return [...rows]
    },

    async findOptions(runId: string, questionIds: string[]): Promise<CheckSheetOption[]> {
      const rows = await db<CheckSheetOption[]>`
        SELECT option.id, option.question_id AS "questionId", option.label,
               option.comment_mode AS "commentMode"
        FROM check_sheet_runs AS run
        JOIN check_sheet_question_options AS option
          ON option.tenant_id = run.tenant_id
          AND option.check_sheet_version_id = run.check_sheet_version_id
        WHERE run.id = ${runId}
          AND option.question_id = ANY(${questionIds}::uuid[])
        ORDER BY option.display_order
      `

      return [...rows]
    },
  }
}
