import type { Sql, TransactionSql } from 'postgres'
import { findRunAccess } from '@/repositories/checkSheetAccess'
import type {
  AnswerOptionRecord,
  AnswerQuestionRecord,
  AnswerRecord,
  AnswerRunRecord,
  AnswerSaveRecord,
  AnswerStageRecord,
} from './types'

/** ロック済みの実行に範囲を限定したトランザクション操作を組み立てる。 */
function createAnswerRunTransaction(
  tx: TransactionSql,
  run: AnswerRunRecord,
): AnswerRunTransaction {
  return {
    async isAssigned(stageId: string, userId: string): Promise<boolean> {
      const [accessRecord] = await findRunAccess(tx, userId, { runId: run.id })
      return accessRecord?.assignedStageIds.includes(stageId) ?? false
    },

    async findStages(): Promise<AnswerStageRecord[]> {
      const stageRecords = await tx<AnswerStageRecord[]>`
        SELECT stage.id, stage.status
        FROM check_sheet_run_groups AS stage
        JOIN check_sheet_groups AS workflow ON workflow.id = stage.group_id
        WHERE stage.run_id = ${run.id}
        ORDER BY workflow.execution_order
      `
      return [...stageRecords]
    },

    async findQuestions(questionId?: string): Promise<AnswerQuestionRecord[]> {
      const questionRecords = await tx<AnswerQuestionRecord[]>`
        SELECT id, parent_id AS "parentId", question AS label, answer_type AS "answerType", required
        FROM check_sheet_questions
        WHERE dispatch_id = ${run.dispatchId} AND node_type = 'QUESTION'
          ${questionId === undefined ? tx`` : tx`AND id = ${questionId}`}
      `
      return [...questionRecords]
    },

    async findOptions(questionId?: string): Promise<AnswerOptionRecord[]> {
      const optionRecords = await tx<AnswerOptionRecord[]>`
        SELECT id, question_id AS "questionId", comment_mode AS "commentMode"
        FROM check_sheet_question_options
        WHERE dispatch_id = ${run.dispatchId}
          ${questionId === undefined ? tx`` : tx`AND question_id = ${questionId}`}
      `
      return [...optionRecords]
    },

    async findAnswers(stageId: string): Promise<AnswerRecord[]> {
      const answerRecords = await tx<AnswerRecord[]>`
        SELECT question_id AS "questionId", selected_option_id AS "selectedOptionId", answer AS text
        FROM check_sheet_answers WHERE run_group_id = ${stageId}
      `
      return [...answerRecords]
    },

    async saveAnswer({
      stageId,
      questionId,
      userId,
      selectedOptionId,
      text,
    }: AnswerSaveRecord): Promise<void> {
      if (selectedOptionId === null && text === null) {
        await tx`DELETE FROM check_sheet_answers WHERE run_group_id = ${stageId} AND question_id = ${questionId}`
        return
      }

      await tx`
        INSERT INTO check_sheet_answers (dispatch_id, run_group_id, question_id, selected_option_id, answered_by, answer)
        VALUES (${run.dispatchId}, ${stageId}, ${questionId}, ${selectedOptionId}, ${userId}, ${text})
        ON CONFLICT (dispatch_id, run_group_id, question_id) DO UPDATE SET
          selected_option_id = EXCLUDED.selected_option_id, answered_by = EXCLUDED.answered_by,
          answer = EXCLUDED.answer, updated_at = now()
      `
    },

    async completeStage(stageId: string, userId: string, completedAt: Date): Promise<void> {
      await tx`
        UPDATE check_sheet_answers SET status = 'COMPLETED', completed_by = ${userId},
          completed_at = ${completedAt}, updated_at = ${completedAt}
        WHERE run_group_id = ${stageId}
      `
      await tx`
        UPDATE check_sheet_run_groups SET status = 'COMPLETED', completed_by = ${userId},
          completed_at = ${completedAt}, updated_at = ${completedAt}
        WHERE id = ${stageId}
      `
    },

    async startStage(stageId: string, startedAt: Date): Promise<void> {
      await tx`UPDATE check_sheet_run_groups SET status = 'IN_PROGRESS', updated_at = ${startedAt} WHERE id = ${stageId}`
    },

    async completeRun(completedAt: Date): Promise<void> {
      await tx`
        UPDATE check_sheet_runs SET status = 'COMPLETED', completed_at = ${completedAt}, updated_at = ${completedAt}
        WHERE id = ${run.id}
      `
    },
  }
}

export interface AnswerRunTransaction {
  /** 実行内の指定工程を担当するユーザーか確認する。 */
  isAssigned(stageId: string, userId: string): Promise<boolean>

  /** 実行に属する工程を実施順で取得する。 */
  findStages(): Promise<AnswerStageRecord[]>

  /** 実行の配布に属する設問を取得する。IDを指定すると1問に絞る。 */
  findQuestions(questionId?: string): Promise<AnswerQuestionRecord[]>

  /** 実行の配布に属する選択肢を取得する。設問IDを指定するとその設問に絞る。 */
  findOptions(questionId?: string): Promise<AnswerOptionRecord[]>

  /** 指定工程に保存済みの回答を取得する。 */
  findAnswers(stageId: string): Promise<AnswerRecord[]>

  /** 回答を追加または更新し、空欄に戻された任意回答は削除する。 */
  saveAnswer(record: AnswerSaveRecord): Promise<void>

  /** 工程とその回答を完了し、完了者と時刻を記録する。 */
  completeStage(stageId: string, userId: string, completedAt: Date): Promise<void>

  /** 開始待ちだった工程を進行中にする。 */
  startStage(stageId: string, startedAt: Date): Promise<void>

  /** 実行全体を完了し、完了日時を記録する。 */
  completeRun(completedAt: Date): Promise<void>
}

export interface CheckSheetAnswerRepository {
  /** 実行をロックし、同じ実行への保存と工程の完了を直列化する。 */
  withLockedRun<T>(
    runId: string,
    action: (run: AnswerRunRecord, transaction: AnswerRunTransaction) => Promise<T>,
  ): Promise<T | null>
}

/** 実行をロックして回答・工程を更新するリポジトリを生成する。 */
export function createCheckSheetAnswerRepository(db: Sql): CheckSheetAnswerRepository {
  return {
    withLockedRun<T>(
      runId: string,
      action: (run: AnswerRunRecord, transaction: AnswerRunTransaction) => Promise<T>,
    ): Promise<T | null> {
      // 業務判定の読み取りから更新までが同じロックの範囲に入る。
      return db.begin(async (tx): Promise<T | null> => {
        const [runRecord] = await tx<[AnswerRunRecord?]>`
          SELECT run.id, run.status, run.dispatch_id AS "dispatchId", dispatch.due_at AS "dueAt"
          FROM check_sheet_runs AS run
          JOIN check_sheet_dispatches AS dispatch ON dispatch.id = run.dispatch_id
          WHERE run.id = ${runId}
          FOR UPDATE OF run
        `
        return runRecord ? action(runRecord, createAnswerRunTransaction(tx, runRecord)) : null
      })
    },
  }
}
