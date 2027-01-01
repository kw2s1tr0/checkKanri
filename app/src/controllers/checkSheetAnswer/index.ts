import { type Context, Hono } from 'hono'
import type { AuthenticatedEnv } from '@/context/types'
import { handleError } from '@/handlers/errors'
import { HttpStatus } from '@/http/status'
import type { CheckSheetService } from '@/services/checkSheet'
import type { CheckSheetRunPage } from '@/services/checkSheet/types'
import type { CheckSheetAnswerService } from '@/services/checkSheetAnswer'
import { AnswerInputError } from '@/services/checkSheetAnswer/errors'
import type { SaveAnswerInput, SaveAnswerResult } from '@/services/checkSheetAnswer/types'
import { CheckSheetRunView } from '@/views/checkSheet/[runId]/page'
import type { CheckSheetRunViewProps } from '@/views/checkSheet/[runId]/types'
import type { SaveAnswerForm } from './types'
import {
  readSaveAnswerForm,
  validateCompleteStageParams,
  validateSaveAnswerForm,
  validateSaveAnswerParams,
} from './validation'

/** 実行のルートか、指定された親項目の画面へのURLを返す。 */
function questionPath(runId: string, parentId: string | null): string {
  return parentId ? `/checkSheet/${runId}/${parentId}` : `/checkSheet/${runId}`
}

/** 回答保存と工程完了のPOSTを登録する。 */
export function checkSheetAnswerController(
  answerService: CheckSheetAnswerService,
  checkSheetService: CheckSheetService,
): Hono<AuthenticatedEnv> {
  const app: Hono<AuthenticatedEnv> = new Hono()

  /** 閲覧権限を確認し、該当する設問に入力値とエラーを表示する。 */
  async function renderInvalid(
    c: Context<AuthenticatedEnv>,
    error: AnswerInputError,
  ): Promise<Response> {
    const { runId, stageId, questionId } = error.location
    const parentId: string | undefined = error.location.parentId ?? undefined
    const page: CheckSheetRunPage | null = await checkSheetService.getRunPage(
      c.var.currentUser,
      runId,
      parentId,
    )
    if (!page?.items.some(({ id, type }) => id === questionId && type === 'QUESTION')) {
      return c.notFound()
    }

    // 保存前の入力と、完了時に見つかった未回答の設問を該当する階層に表示する。
    const viewProps: CheckSheetRunViewProps = {
      ...page,
      runId,
      parentId,
      initialStageId: stageId,
      answerError: { questionId, stageId, message: error.message, form: error.form },
    }
    c.status(HttpStatus.BadRequest)
    return c.render(CheckSheetRunView(viewProps), { title: page.sheetName })
  }

  // 回答や工程完了の入力エラーは、該当する設問に表示する。
  app.onError((error, c): Response | Promise<Response> => {
    if (error instanceof AnswerInputError) {
      return renderInvalid(c, error)
    }
    return handleError(error, c)
  })

  // 指定工程の回答を保存し、同じ工程の同じ設問に戻る。
  app.post(
    '/:runId/questions/:questionId',
    validateSaveAnswerParams,
    async (c): Promise<Response> => {
      const { runId, questionId } = c.req.valid('param')
      const body: Record<string, unknown> = await c.req.parseBody({ all: true })
      const form: SaveAnswerForm = readSaveAnswerForm(body, questionId)
      validateSaveAnswerForm(form, runId, questionId)

      const input: SaveAnswerInput = {
        runId,
        questionId,
        stageId: form.stageId,
        answer: form.answer,
        comment: form.comment,
      }
      const result: SaveAnswerResult = await answerService.save(input, c.var.currentUser.id)
      return c.redirect(
        `${questionPath(runId, result.parentId)}?stageId=${form.stageId}#question-${questionId}`,
        HttpStatus.SeeOther,
      )
    },
  )

  // 指定工程を完了し、実行の最上位の階層に戻る。
  app.post(
    '/:runId/stages/:stageId/complete',
    validateCompleteStageParams,
    async (c): Promise<Response> => {
      const { runId, stageId } = c.req.valid('param')
      await answerService.complete(runId, stageId, c.var.currentUser.id)
      return c.redirect(questionPath(runId, null), HttpStatus.SeeOther)
    },
  )

  return app
}
