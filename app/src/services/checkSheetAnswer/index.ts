import { getAnswerError, type AnswerContent } from '@/domain/checkSheetAnswer/specification'
import { CheckSheetRun } from '@/domain/checkSheetRun/entity'
import { CheckSheetStage } from '@/domain/checkSheetStage/entity'
import type { CheckSheetAnswerRepository } from '@/repositories/checkSheetAnswer'
import type { AnswerOptionRecord, AnswerQuestionRecord, AnswerRecord, AnswerRunRecord, AnswerStageRecord } from '@/repositories/checkSheetAnswer/types'
import { AnswerResult, type AnswerOutcome, type SaveAnswerInput } from './types'

export interface CheckSheetAnswerService {
  /** 進行中の工程の設問に対して回答を保存する。 */
  save(input: SaveAnswerInput, userId: string): Promise<AnswerOutcome>

  /** 工程の必須回答を確認し、次の工程または実行全体の状態を更新する。 */
  complete(runId: string, stageId: string, userId: string): Promise<AnswerOutcome>
}

function toRun(run: AnswerRunRecord, stages: AnswerStageRecord[]): CheckSheetRun {
  return new CheckSheetRun(run.id, {
    status: run.status, dueAt: run.dueAt,
    stages: stages.map(({ id, status }) => new CheckSheetStage(id, status)),
  })
}

export function createCheckSheetAnswerService(repository: CheckSheetAnswerRepository): CheckSheetAnswerService {
  return {
    async save(input: SaveAnswerInput, userId: string): Promise<AnswerOutcome> {
      const outcome: AnswerOutcome | null = await repository.withLockedRun<AnswerOutcome>(input.runId, async (record, tx) => {
        const stages: AnswerStageRecord[] = await tx.findStages()
        if (!stages.some(({ id }) => id === input.stageId)) {
          return { result: AnswerResult.NotFound }
        }
        if (!await tx.isAssigned(input.stageId, userId)) {
          return { result: AnswerResult.Forbidden }
        }
        const run: CheckSheetRun = toRun(record, stages)
        if (!run.getEditableStageIds(new Date()).includes(input.stageId)) {
          return { result: AnswerResult.Closed }
        }

        const [question]: AnswerQuestionRecord[] = await tx.findQuestions(input.questionId)
        if (!question) {
          return { result: AnswerResult.NotFound }
        }
        const options: AnswerOptionRecord[] = await tx.findOptions(question.id)
        const answer: AnswerContent = question.answerType === 'TEXT'
          ? { selectedOptionId: null, text: input.answer.trim() || null }
          : { selectedOptionId: input.answer || null, text: input.comment.trim() || null }
        const error: string | null = getAnswerError({ ...question, options }, answer)
        if (error || (question.answerType === 'TEXT' && input.comment.trim())) {
          return {
            result: AnswerResult.Invalid, parentId: question.parentId, questionId: question.id,
            message: error ?? 'この設問は自由記述で回答してください。',
          }
        }

        await tx.saveAnswer({ ...answer, stageId: input.stageId, questionId: question.id, userId })
        return { result: AnswerResult.Saved, parentId: question.parentId }
      })
      return outcome ?? { result: AnswerResult.NotFound }
    },

    async complete(runId: string, stageId: string, userId: string): Promise<AnswerOutcome> {
      const outcome: AnswerOutcome | null = await repository.withLockedRun<AnswerOutcome>(runId, async (record, tx) => {
        const stages: AnswerStageRecord[] = await tx.findStages()
        if (!stages.some(({ id }) => id === stageId)) {
          return { result: AnswerResult.NotFound }
        }
        if (!await tx.isAssigned(stageId, userId)) {
          return { result: AnswerResult.Forbidden }
        }
        const run: CheckSheetRun = toRun(record, stages)
        const now: Date = new Date()
        if (!run.getEditableStageIds(now).includes(stageId)) {
          return { result: AnswerResult.Closed }
        }

        // 表示していない階層も含めて、完了に必要な回答を検証する。
        const questions: AnswerQuestionRecord[] = await tx.findQuestions()
        const options: AnswerOptionRecord[] = await tx.findOptions()
        const answers: AnswerRecord[] = await tx.findAnswers(stageId)
        const optionsByQuestion: Map<string, AnswerOptionRecord[]> = Map.groupBy(options, ({ questionId }) => questionId)
        const answersByQuestion: Map<string, AnswerRecord> = new Map(answers.map((answer) => [answer.questionId, answer]))
        for (const question of questions) {
          const answer: AnswerContent = answersByQuestion.get(question.id) ?? { selectedOptionId: null, text: null }
          const error: string | null = getAnswerError({ ...question, options: optionsByQuestion.get(question.id) ?? [] }, answer)
          if (error) {
            return { result: AnswerResult.Invalid, parentId: question.parentId, questionId: question.id, message: `${question.label}：${error}` }
          }
        }

        await tx.completeStage(stageId, userId, now)
        const transition = run.getNextStageAfterCompletion(stageId)
        if (transition === 'COMPLETED') {
          await tx.completeRun(now)
        } else if (transition !== null) {
          await tx.startStage(transition, now)
        }
        return { result: AnswerResult.Completed }
      })
      return outcome ?? { result: AnswerResult.NotFound }
    },
  }
}
