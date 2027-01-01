import { type Context, Hono } from 'hono'
import type { AuthenticatedEnv } from '@/context/types'
import { handleError } from '@/handlers/errors'
import { HttpStatus } from '@/http/status'
import type { CheckSheetDispatchService } from '@/services/checkSheetDispatch'
import { DispatchInputError } from '@/services/checkSheetDispatch/errors'
import type { DispatchCreateInput, DispatchCreatePage } from '@/services/checkSheetDispatch/types'
import { DispatchCreateView } from '@/views/checkSheet/dispatches/[checkSheetId]/new/page'
import type { DispatchCreateViewProps } from '@/views/checkSheet/dispatches/[checkSheetId]/new/types'
import { DispatchFormError } from './errors'
import type { DispatchCreateForm } from './types'
import { readDispatchCreateForm, validateDispatchForm, validateDispatchParams } from './validation'

/** 配布フォームの表示、登録、入力エラー時の再表示を扱うルートを登録する。 */
export function checkSheetDispatchController(
  service: CheckSheetDispatchService,
): Hono<AuthenticatedEnv> {
  const app: Hono<AuthenticatedEnv> = new Hono()

  /** 対象シートと候補を取得し、配布フォームを描画する。 */
  async function renderForm(
    c: Context<AuthenticatedEnv>,
    checkSheetId: string,
    values?: DispatchCreateForm,
    error?: string,
  ): Promise<Response> {
    const page: DispatchCreatePage = await service.getCreatePage(checkSheetId, c.var.currentUser)
    const viewProps: DispatchCreateViewProps = { ...page, checkSheetId, values, error }
    // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
    return c.render(DispatchCreateView(viewProps), { title: '配布を作成' })
  }

  // 配布の入力エラーは、入力値と理由を添えてフォームを再表示する。
  app.onError(async (error, c): Promise<Response> => {
    if (error instanceof DispatchFormError) {
      c.status(HttpStatus.BadRequest)
      return renderForm(c, error.checkSheetId, error.form, error.message)
    }
    const checkSheetId: string | undefined = c.req.param('checkSheetId')
    if (error instanceof DispatchInputError && checkSheetId) {
      const body: Record<string, unknown> = await c.req.parseBody({ all: true })
      c.status(HttpStatus.BadRequest)
      return renderForm(c, checkSheetId, readDispatchCreateForm(body), error.message)
    }
    return handleError(error, c)
  })

  // 配布権限を確認し、指定のシートの配布フォームを表示する。
  app.get('/:checkSheetId/new', validateDispatchParams, (c) =>
    renderForm(c, c.req.valid('param').checkSheetId),
  )

  // 配布内容を検証して登録し、そのシートの実行一覧へ移動する。
  app.post(
    '/:checkSheetId',
    validateDispatchParams,
    validateDispatchForm,
    async (c): Promise<Response> => {
      const { checkSheetId } = c.req.valid('param')
      const input: DispatchCreateInput = c.req.valid('form')
      await service.create(checkSheetId, input, c.var.currentUser)
      return c.redirect(`/checkSheet/runs/${checkSheetId}`, HttpStatus.SeeOther)
    },
  )

  return app
}
