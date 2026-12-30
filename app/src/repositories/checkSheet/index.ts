import type { Sql } from 'postgres'
import type { CheckSheetItem, CheckSheetOption, CheckSheetRepository, CheckSheetRun, CheckSheetRunListRow, CheckSheetStage, CheckSheetStageAnswer } from './types'

export function createCheckSheetRepository(db: Sql): CheckSheetRepository {
  return {
    async findRuns(): Promise<CheckSheetRunListRow[]> {
      const rows = await db<CheckSheetRunListRow[]>`
        SELECT run.id, sheet.name AS "sheetName", dispatch.name AS "dispatchName",
               COALESCE(target_user.name, target_org.name) AS "targetName", run.status
        FROM check_sheet_runs AS run
        JOIN check_sheet_dispatches AS dispatch ON dispatch.id = run.dispatch_id
        JOIN check_sheet_versions AS version ON version.id = run.check_sheet_version_id
        JOIN check_sheets AS sheet ON sheet.id = version.check_sheet_id
        LEFT JOIN users AS target_user ON target_user.id = run.target_user_id
        LEFT JOIN master_values AS target_org ON target_org.id = run.target_org_value_id
        ORDER BY run.created_at DESC, run.id
      `

      return [...rows]
    },

    async findRun(runId: string): Promise<CheckSheetRun | null> {
      const [run] = await db<[CheckSheetRun?]>`
        SELECT sheet.name AS "sheetName",
               dispatch.name AS "dispatchName",
               version.version_number AS "versionNumber",
               run.status,
               dispatch.due_at AS "dueAt"
        FROM check_sheet_runs AS run
        JOIN check_sheet_dispatches AS dispatch
          ON dispatch.check_sheet_version_id = run.check_sheet_version_id
          AND dispatch.id = run.dispatch_id
        JOIN check_sheet_versions AS version
          ON version.id = run.check_sheet_version_id
        JOIN check_sheets AS sheet
          ON sheet.id = version.check_sheet_id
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
          ON item.check_sheet_version_id = run.check_sheet_version_id
        LEFT JOIN check_sheet_questions AS parent
          ON parent.check_sheet_version_id = item.check_sheet_version_id
          AND parent.id = item.parent_id
        WHERE run.id = ${runId}
          AND item.parent_id IS NOT DISTINCT FROM ${parentId ?? null}
        ORDER BY item.display_order
      `

      return [...rows]
    },

    async findStages(runId: string): Promise<CheckSheetStage[]> {
      const rows = await db<CheckSheetStage[]>`
        SELECT stage.id, workflow.name, stage.status
        FROM check_sheet_run_groups AS stage
        JOIN check_sheet_groups AS workflow
          ON workflow.check_sheet_version_id = stage.check_sheet_version_id
          AND workflow.id = stage.group_id
        WHERE stage.run_id = ${runId}
        ORDER BY workflow.execution_order
      `

      return [...rows]
    },

    async findOptions(runId: string, questionIds: string[]): Promise<CheckSheetOption[]> {
      const rows = await db<CheckSheetOption[]>`
        SELECT option.id, option.question_id AS "questionId", option.label,
               option.comment_mode AS "commentMode"
        FROM check_sheet_runs AS run
        JOIN check_sheet_question_options AS option
          ON option.check_sheet_version_id = run.check_sheet_version_id
        WHERE run.id = ${runId}
          AND option.question_id = ANY(${questionIds}::uuid[])
        ORDER BY option.display_order
      `

      return [...rows]
    },

    async findStageAnswers(runId: string, questionIds: string[]): Promise<CheckSheetStageAnswer[]> {
      const rows = await db<CheckSheetStageAnswer[]>`
        SELECT stage.id AS "stageId",
               answer.question_id AS "questionId", answer.selected_option_id AS "selectedOptionId",
               answer.answer AS text
        FROM check_sheet_run_groups AS stage
        JOIN check_sheet_answers AS answer
          ON answer.check_sheet_version_id = stage.check_sheet_version_id
          AND answer.run_group_id = stage.id
        WHERE stage.run_id = ${runId}
          AND answer.question_id = ANY(${questionIds}::uuid[])
      `

      return [...rows]
    },
  }
}
