import type { Sql } from 'postgres'
import type {
  CheckSheetInsert,
  CheckSheetItem,
  CheckSheetListRow,
  CheckSheetOption,
  CheckSheetRun,
  CheckSheetRunListRow,
  CheckSheetStage,
  CheckSheetStageAnswer,
} from './types'

export interface CheckSheetRepository {
  /** チェックシート本体を作成日時の新しい順に取得する。 */
  findSheets(): Promise<CheckSheetListRow[]>

  /** 指定した名前のチェックシートが登録済みか確認する。 */
  existsSheetName(name: string): Promise<boolean>

  /** チェックシート名を取得する。該当するシートがなければ `null`。 */
  findSheetName(checkSheetId: string): Promise<string | null>

  /** 指定したシートの実行を作成日時の新しい順に取得する。 */
  findRuns(checkSheetId: string): Promise<CheckSheetRunListRow[]>

  /**
   * 実行の表示情報と進捗状態、配布の締切を取得する。
   * @returns 実行情報。該当する実行がなければ `null`。
   */
  findRun(runId: string): Promise<CheckSheetRun | null>

  /**
   * 実行と同じ配布にある直下の項目を表示順で取得する。
   * @param runId 項目の取得範囲を決める実行 ID。
   * @param parentId 親の項目 ID。省略するとシート直下を取得する。
   * @returns 直下の項目。該当する子がなければ空配列。
   */
  findItems(runId: string, parentId?: string): Promise<CheckSheetItem[]>

  /** 未回答の工程も含め、指定した実行の工程を実施順で取得する。 */
  findStages(runId: string): Promise<CheckSheetStage[]>

  /** 実行と同じ配布から、指定した設問の選択肢を表示順で取得する。 */
  findOptions(runId: string, questionIds: string[]): Promise<CheckSheetOption[]>

  /** 指定した実行の各工程から、指定した設問の保存済み回答を取得する。 */
  findStageAnswers(runId: string, questionIds: string[]): Promise<CheckSheetStageAnswer[]>
}

/** チェックシートや実行の参照に使うリポジトリを生成する。 */
export function createCheckSheetRepository(db: Sql): CheckSheetRepository {
  return {
    async findSheets(): Promise<CheckSheetListRow[]> {
      const records = await db<CheckSheetListRow[]>`
        SELECT id, name, description
        FROM check_sheets
        ORDER BY created_at DESC, id
      `

      return [...records]
    },

    async existsSheetName(name: string): Promise<boolean> {
      const [record] = await db<[{ exists: boolean }]>`
        SELECT EXISTS (SELECT 1 FROM check_sheets WHERE name = ${name})
      `

      return record.exists
    },

    async findSheetName(checkSheetId: string): Promise<string | null> {
      const [sheetRecord] = await db<[{ name: string }?]>`
        SELECT name
        FROM check_sheets
        WHERE id = ${checkSheetId}
      `

      return sheetRecord?.name ?? null
    },

    async findRuns(checkSheetId: string): Promise<CheckSheetRunListRow[]> {
      const records = await db<CheckSheetRunListRow[]>`
        SELECT run.id, dispatch.name AS "dispatchName",
               COALESCE(target_user.name, target_org.name) AS "targetName",
               run.status, dispatch.starts_at AS "startsAt"
        FROM check_sheet_runs AS run
        JOIN check_sheet_dispatches AS dispatch ON dispatch.id = run.dispatch_id
        LEFT JOIN users AS target_user ON target_user.id = run.target_user_id
        LEFT JOIN master_values AS target_org ON target_org.id = run.target_org_value_id
        WHERE dispatch.check_sheet_id = ${checkSheetId}
        ORDER BY run.created_at DESC, run.id
      `

      return [...records]
    },

    async findRun(runId: string): Promise<CheckSheetRun | null> {
      const [runRecord] = await db<[CheckSheetRun?]>`
        SELECT sheet.id AS "checkSheetId", sheet.name AS "sheetName",
               dispatch.name AS "dispatchName",
               run.status,
               dispatch.starts_at AS "startsAt",
               dispatch.due_at AS "dueAt"
        FROM check_sheet_runs AS run
        JOIN check_sheet_dispatches AS dispatch ON dispatch.id = run.dispatch_id
        JOIN check_sheets AS sheet ON sheet.id = dispatch.check_sheet_id
        WHERE run.id = ${runId}
      `

      return runRecord ?? null
    },

    async findItems(runId: string, parentId?: string): Promise<CheckSheetItem[]> {
      const records = await db<CheckSheetItem[]>`
        SELECT item.id, item.question AS label, item.node_type AS type,
               item.answer_type AS "answerType",
               parent.parent_id AS "parentParentId"
        FROM check_sheet_runs AS run
        JOIN check_sheet_questions AS item
          ON item.dispatch_id = run.dispatch_id
        LEFT JOIN check_sheet_questions AS parent
          ON parent.dispatch_id = item.dispatch_id
          AND parent.id = item.parent_id
        WHERE run.id = ${runId}
          AND item.parent_id IS NOT DISTINCT FROM ${parentId ?? null}
        ORDER BY item.display_order
      `

      return [...records]
    },

    async findStages(runId: string): Promise<CheckSheetStage[]> {
      const records = await db<CheckSheetStage[]>`
        SELECT stage.id, workflow.name, stage.status
        FROM check_sheet_run_groups AS stage
        JOIN check_sheet_groups AS workflow
          ON workflow.dispatch_id = stage.dispatch_id
          AND workflow.id = stage.group_id
        WHERE stage.run_id = ${runId}
        ORDER BY workflow.execution_order
      `

      return [...records]
    },

    async findOptions(runId: string, questionIds: string[]): Promise<CheckSheetOption[]> {
      const records = await db<CheckSheetOption[]>`
        SELECT option.id, option.question_id AS "questionId", option.label,
               option.comment_mode AS "commentMode"
        FROM check_sheet_runs AS run
        JOIN check_sheet_question_options AS option
          ON option.dispatch_id = run.dispatch_id
        WHERE run.id = ${runId}
          AND option.question_id = ANY(${questionIds}::uuid[])
        ORDER BY option.display_order
      `

      return [...records]
    },

    async findStageAnswers(runId: string, questionIds: string[]): Promise<CheckSheetStageAnswer[]> {
      const records = await db<CheckSheetStageAnswer[]>`
        SELECT stage.id AS "stageId",
               answer.question_id AS "questionId", answer.selected_option_id AS "selectedOptionId",
               answer.answer AS text
        FROM check_sheet_run_groups AS stage
        JOIN check_sheet_answers AS answer
          ON answer.dispatch_id = stage.dispatch_id
          AND answer.run_group_id = stage.id
        WHERE stage.run_id = ${runId}
          AND answer.question_id = ANY(${questionIds}::uuid[])
      `

      return [...records]
    },
  }
}

export interface CheckSheetWriteRepository {
  /**
   * シートと最初の管理者を同じトランザクションで保存する。
   * @returns 保存に成功したら `true`。
   * @throws データベースの保存エラー。
   */
  createSheet(input: CheckSheetInsert): Promise<boolean>
}

/** チェックシート本体と管理者を登録するリポジトリを生成する。 */
export function createCheckSheetWriteRepository(db: Sql): CheckSheetWriteRepository {
  return {
    createSheet({ name, description, adminUserId, creatorId }: CheckSheetInsert): Promise<boolean> {
      return db.begin(async (tx): Promise<boolean> => {
        const [sheetRecord] = await tx<[{ id: string }]>`
          INSERT INTO check_sheets (name, description, created_by)
          VALUES (${name}, ${description}, ${creatorId})
          RETURNING id
        `

        await tx`
          INSERT INTO check_sheet_admins (check_sheet_id, user_id)
          VALUES (${sheetRecord.id}, ${adminUserId})
        `
        return true
      })
    },
  }
}
