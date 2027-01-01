import { HTTPException } from 'hono/http-exception'
import { getAnswerError, type AnswerContent } from '@/domain/checkSheetAnswer/specification'
import { CheckSheetRun } from '@/domain/checkSheetRun/entity'
import { CheckSheetStage } from '@/domain/checkSheetStage/entity'
import type { CheckSheetAnswerRepository } from '@/repositories/checkSheetAnswer'
import type { AnswerOptionRecord, AnswerQuestionRecord, AnswerRecord, AnswerRunRecord, AnswerStageRecord } from '@/repositories/checkSheetAnswer/types'
import { AnswerInputError } from './errors'
import type { SaveAnswerInput, SaveAnswerResult } from './types'

export interface CheckSheetAnswerService {
  /** 進行中の工程の設問に対して回答を保存する。 */
  save(input: SaveAnswerInput, userId: string): Promise<SaveAnswerResult>

  /** 工程の必須回答を確認し、次の工程または実行全体の状態を更新する。 */
  complete(runId: string, stageId: string, userId: string): Promise<void>
}

function toRun(runRecord: AnswerRunRecord, stageRecords: AnswerStageRecord[]): CheckSheetRun {
  return new CheckSheetRun(runRecord.id, {
    status: runRecord.status, dueAt: runRecord.dueAt,
    stages: stageRecords.map(({ id, status }) => new CheckSheetStage(id, status)),
  })
}

export function createCheckSheetAnswerService(repository: CheckSheetAnswerRepository): CheckSheetAnswerService {
  return {
    async save(input: SaveAnswerInput, userId: string): Promise<SaveAnswerResult> {
      const result: SaveAnswerResult | null = await repository.withLockedRun(input.runId, async (runRecord, tx): Promise<SaveAnswerResult> => {
        const stageRecords: AnswerStageRecord[] = await tx.findStages()
        if (!stageRecords.some(({ id }) => id === input.stageId)) {
          throw new HTTPException(404)
        }
        if (!await tx.isAssigned(input.stageId, userId)) {
          throw new HTTPException(403)
        }
        const run: CheckSheetRun = toRun(runRecord, stageRecords)
        if (!run.getEditableStageIds(new Date()).includes(input.stageId)) {
          throw new HTTPException(409)
        }

        const [questionRecord]: AnswerQuestionRecord[] = await tx.findQuestions(input.questionId)
        if (!questionRecord) {
          throw new HTTPException(404)
        }
        const optionRecords: AnswerOptionRecord[] = await tx.findOptions(questionRecord.id)
        const answer: AnswerContent = questionRecord.answerType === 'TEXT'
          ? { selectedOptionId: null, text: input.answer.trim() || null }
          : { selectedOptionId: input.answer || null, text: input.comment.trim() || null }
        const error: string | null = getAnswerError({ ...questionRecord, options: optionRecords }, answer)
        if (error || (questionRecord.answerType === 'TEXT' && input.comment.trim())) {
          throw new AnswerInputError(
            error ?? 'この設問は自由記述で回答してください。',
            { runId: input.runId, stageId: input.stageId, questionId: questionRecord.id, parentId: questionRecord.parentId },
            { answer: input.answer, comment: input.comment },
          )
        }

        await tx.saveAnswer({ ...answer, stageId: input.stageId, questionId: questionRecord.id, userId })
        return { parentId: questionRecord.parentId }
      })
      if (result === null) {
        throw new HTTPException(404)
      }
      return result
    },

    async complete(runId: string, stageId: string, userId: string): Promise<void> {
      const result: void | null = await repository.withLockedRun(runId, async (runRecord, tx): Promise<void> => {
        const stageRecords: AnswerStageRecord[] = await tx.findStages()
        if (!stageRecords.some(({ id }) => id === stageId)) {
          throw new HTTPException(404)
        }
        if (!await tx.isAssigned(stageId, userId)) {
          throw new HTTPException(403)
        }
        const run: CheckSheetRun = toRun(runRecord, stageRecords)
        const now: Date = new Date()
        if (!run.getEditableStageIds(now).includes(stageId)) {
          throw new HTTPException(409)
        }

        // 表示していない階層も含めて、完了に必要な回答を検証する。
        const questionRecords: AnswerQuestionRecord[] = await tx.findQuestions()
        const optionRecords: AnswerOptionRecord[] = await tx.findOptions()
        const answerRecords: AnswerRecord[] = await tx.findAnswers(stageId)
        const optionsByQuestion: Map<string, AnswerOptionRecord[]> = Map.groupBy(optionRecords, ({ questionId }) => questionId)
        const answersByQuestion: Map<string, AnswerRecord> = new Map(answerRecords.map((record) => [record.questionId, record]))
        for (const questionRecord of questionRecords) {
          const answer: AnswerContent = answersByQuestion.get(questionRecord.id) ?? { selectedOptionId: null, text: null }
          const error: string | null = getAnswerError({ ...questionRecord, options: optionsByQuestion.get(questionRecord.id) ?? [] }, answer)
          if (error) {
            throw new AnswerInputError(`${questionRecord.label}：${error}`, {
              runId, stageId, parentId: questionRecord.parentId, questionId: questionRecord.id,
            })
          }
        }

        await tx.completeStage(stageId, userId, now)
        const transition = run.getNextStageAfterCompletion(stageId)
        if (transition === 'COMPLETED') {
          await tx.completeRun(now)
        } else if (transition !== null) {
          await tx.startStage(transition, now)
        }
      })
      if (result === null) {
        throw new HTTPException(404)
      }
    },
  }
}
