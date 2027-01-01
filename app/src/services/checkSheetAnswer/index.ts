import { HTTPException } from 'hono/http-exception'
import { type AnswerContent, getAnswerError } from '@/domain/checkSheetAnswer/specification'
import { CheckSheetRun } from '@/domain/checkSheetRun/entity'
import { CheckSheetStage } from '@/domain/checkSheetStage/entity'
import { HttpStatus } from '@/http/status'
import type {
  AnswerRunTransaction,
  CheckSheetAnswerRepository,
} from '@/repositories/checkSheetAnswer'
import type {
  AnswerOptionRecord,
  AnswerQuestionRecord,
  AnswerRecord,
  AnswerRunRecord,
  AnswerStageRecord,
} from '@/repositories/checkSheetAnswer/types'
import { AnswerInputError } from './errors'
import type { SaveAnswerInput, SaveAnswerResult } from './types'

/** ロック中の実行で、指定工程の存在・担当・編集期限を確認する。 */
async function requireEditableRun(
  repository: AnswerRunTransaction,
  runRecord: AnswerRunRecord,
  stageId: string,
  userId: string,
): Promise<{ run: CheckSheetRun; now: Date }> {
  const stageRecords: AnswerStageRecord[] = await repository.findStages()
  if (!stageRecords.some(({ id }) => id === stageId)) {
    throw new HTTPException(HttpStatus.NotFound)
  }
  if (!(await repository.isAssigned(stageId, userId))) {
    throw new HTTPException(HttpStatus.Forbidden)
  }

  const run: CheckSheetRun = new CheckSheetRun(runRecord.id, {
    status: runRecord.status,
    startsAt: runRecord.startsAt,
    dueAt: runRecord.dueAt,
    stages: stageRecords.map(({ id, status }) => new CheckSheetStage(id, status)),
  })
  const now: Date = new Date()
  if (!run.getEditableStageIds(now).includes(stageId)) {
    throw new HTTPException(HttpStatus.Conflict)
  }
  return { run, now }
}

export interface CheckSheetAnswerService {
  /** 進行中の工程の設問に対して回答を保存する。 */
  save(input: SaveAnswerInput, userId: string): Promise<SaveAnswerResult>

  /** 工程の必須回答を確認し、次の工程または実行全体の状態を更新する。 */
  complete(runId: string, stageId: string, userId: string): Promise<void>
}

/** 回答の保存と工程の進行を扱うServiceを組み立てる。 */
export function createCheckSheetAnswerService(
  repository: CheckSheetAnswerRepository,
): CheckSheetAnswerService {
  return {
    async save(input: SaveAnswerInput, userId: string): Promise<SaveAnswerResult> {
      const result: SaveAnswerResult | null = await repository.withLockedRun(
        input.runId,
        async (runRecord, tx): Promise<SaveAnswerResult> => {
          // 指定の工程を担当していて、現在も編集できるかを確認する。
          await requireEditableRun(tx, runRecord, input.stageId, userId)

          // 設問の回答形式に合わせて入力を読み取り、選択肢や補足の条件を確認する。
          const [questionRecord]: AnswerQuestionRecord[] = await tx.findQuestions(input.questionId)
          if (!questionRecord) {
            throw new HTTPException(HttpStatus.NotFound)
          }
          const optionRecords: AnswerOptionRecord[] = await tx.findOptions(questionRecord.id)
          const answer: AnswerContent =
            questionRecord.answerType === 'TEXT'
              ? { selectedOptionId: null, text: input.answer.trim() || null }
              : { selectedOptionId: input.answer || null, text: input.comment.trim() || null }
          const error: string | null = getAnswerError(
            { ...questionRecord, options: optionRecords },
            answer,
          )
          if (error || (questionRecord.answerType === 'TEXT' && input.comment.trim())) {
            throw new AnswerInputError(
              // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
              error ?? 'この設問は自由記述で回答してください。',
              {
                runId: input.runId,
                stageId: input.stageId,
                questionId: questionRecord.id,
                parentId: questionRecord.parentId,
              },
              { answer: input.answer, comment: input.comment },
            )
          }

          // 検証済みの回答を工程と設問の組み合わせに保存する。
          await tx.saveAnswer({
            ...answer,
            stageId: input.stageId,
            questionId: questionRecord.id,
            userId,
          })
          return { parentId: questionRecord.parentId }
        },
      )
      if (result === null) {
        throw new HTTPException(HttpStatus.NotFound)
      }
      return result
    },

    async complete(runId: string, stageId: string, userId: string): Promise<void> {
      const result: undefined | null = await repository.withLockedRun(
        runId,
        async (runRecord, tx): Promise<undefined> => {
          // 担当者が操作できる工程か、実行をロックした状態で確認する。
          const { run, now } = await requireEditableRun(tx, runRecord, stageId, userId)

          // 表示していない階層も含めて、完了に必要な回答を検証する。
          const questionRecords: AnswerQuestionRecord[] = await tx.findQuestions()
          const optionRecords: AnswerOptionRecord[] = await tx.findOptions()
          const answerRecords: AnswerRecord[] = await tx.findAnswers(stageId)

          const optionsByQuestion: Map<string, AnswerOptionRecord[]> = Map.groupBy(
            optionRecords,
            ({ questionId }) => questionId,
          )
          const answersByQuestion: Map<string, AnswerRecord> = new Map(
            answerRecords.map((record) => [record.questionId, record]),
          )

          for (const questionRecord of questionRecords) {
            const answer: AnswerContent = answersByQuestion.get(questionRecord.id) ?? {
              selectedOptionId: null,
              text: null,
            }
            const error: string | null = getAnswerError(
              { ...questionRecord, options: optionsByQuestion.get(questionRecord.id) ?? [] },
              answer,
            )
            if (error) {
              throw new AnswerInputError(`${questionRecord.label}：${error}`, {
                runId,
                stageId,
                parentId: questionRecord.parentId,
                questionId: questionRecord.id,
              })
            }
          }

          // 工程の完了と、次の工程または実行全体への遷移をまとめて保存する。
          await tx.completeStage(stageId, userId, now)
          const transition = run.getNextStageAfterCompletion(stageId)
          if (transition === 'COMPLETED') {
            await tx.completeRun(now)
          } else if (transition !== null) {
            await tx.startStage(transition, now)
          }
        },
      )
      if (result === null) {
        throw new HTTPException(HttpStatus.NotFound)
      }
    },
  }
}
