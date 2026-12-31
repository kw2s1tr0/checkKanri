import { Hono, type Context, type MiddlewareHandler } from 'hono'
import { HTTPException } from 'hono/http-exception'
import type { CheckSheetAccess } from '@/domain/checkSheetAccess/entity'
import type { CheckSheetAccessService } from '@/services/checkSheetAccess'
import type { AuthenticatedEnv } from '@/context/types'
import type { CheckSheetService } from '@/services/checkSheet'
import type { CheckSheetRunPage } from '@/services/checkSheet/types'
import type { CheckSheetAnswerService } from '@/services/checkSheetAnswer'
import { AnswerResult, type AnswerOutcome, type SaveAnswerInput } from '@/services/checkSheetAnswer/types'
import { CheckSheetRunView } from '@/views/checkSheet/[runId]/page'
import type { CheckSheetRunViewProps } from '@/views/checkSheet/[runId]/types'
import type { SaveAnswerForm } from './types'
import { saveAnswerFormSchema, validateCompleteStageParams, validateSaveAnswerParams } from './validation'

function questionPath(runId: string, parentId: string | null): string {
  return parentId ? `/checkSheet/${runId}/${parentId}` : `/checkSheet/${runId}`
}

export function checkSheetAnswerController(
  answers: CheckSheetAnswerService,
  sheets: CheckSheetService,
  access: CheckSheetAccessService,
  requireLogin: MiddlewareHandler<AuthenticatedEnv>,
): Hono {
  const app: Hono = new Hono()

  async function renderInvalid(
    c: Context, runId: string, stageId: string, outcome: Extract<AnswerOutcome, { result: AnswerResult.Invalid }>,
    form?: SaveAnswerForm,
  ): Promise<Response> {
    const parentId: string | undefined = outcome.parentId ?? undefined
    const page: CheckSheetRunPage | null = await sheets.getRunPage(runId, parentId)
    if (page === null) {
      return c.notFound()
    }

    const currentUser = c.var.currentUser
    if (!currentUser) {
      throw new HTTPException(401)
    }
    const authorization: CheckSheetAccess = await access.getAccess(currentUser, { runId })
    if (!authorization.canViewRun(runId)) {
      return c.notFound()
    }

    // 保存前の入力と、完了時に見つかった未回答の設問を該当する階層に表示する。
    const viewProps: CheckSheetRunViewProps = {
      ...page, runId, parentId, initialStageId: stageId,
      editableStageIds: authorization.editableStages(runId, page.editableStageIds),
      answerError: { questionId: outcome.questionId, stageId, message: outcome.message, form },
    }
    c.status(400)
    return c.render(CheckSheetRunView(viewProps), { title: page.sheetName })
  }

  app.post('/:runId/questions/:questionId', validateSaveAnswerParams, requireLogin, async (c): Promise<Response> => {
    const { runId, questionId } = c.req.valid('param')
    const body: FormData = await c.req.formData()
    const stageId: FormDataEntryValue | null = body.get('stageId')
    const parsed = saveAnswerFormSchema.safeParse({
      stageId,
      answer: body.get(`answer-${questionId}-${stageId}`) ?? '',
      comment: body.get(`comment-${questionId}-${stageId}`) ?? '',
    })
    if (!parsed.success) {
      throw new HTTPException(400)
    }

    const form: SaveAnswerForm = parsed.data
    const input: SaveAnswerInput = { ...form, runId, questionId }
    const outcome: AnswerOutcome = await answers.save(input, c.var.currentUser.id)
    switch (outcome.result) {
      case AnswerResult.Saved:
        return c.redirect(`${questionPath(runId, outcome.parentId)}?stageId=${form.stageId}#question-${questionId}`, 303)
      case AnswerResult.Invalid:
        return renderInvalid(c, runId, form.stageId, outcome, form)
      case AnswerResult.Closed:
        throw new HTTPException(409)
      case AnswerResult.Forbidden:
        throw new HTTPException(403)
      default:
        return c.notFound()
    }
  })

  app.post('/:runId/stages/:stageId/complete', validateCompleteStageParams, requireLogin, async (c): Promise<Response> => {
    const { runId, stageId } = c.req.valid('param')
    const outcome: AnswerOutcome = await answers.complete(runId, stageId, c.var.currentUser.id)
    switch (outcome.result) {
      case AnswerResult.Completed:
        return c.redirect(questionPath(runId, null), 303)
      case AnswerResult.Invalid:
        return renderInvalid(c, runId, stageId, outcome)
      case AnswerResult.Closed:
        throw new HTTPException(409)
      case AnswerResult.Forbidden:
        throw new HTTPException(403)
      default:
        return c.notFound()
    }
  })

  return app
}
