import { Hono, type Context } from 'hono'
import type { AuthenticatedEnv } from '@/context/types'
import { handleError } from '@/handlers/errors'
import type { CheckSheetDispatchService } from '@/services/checkSheetDispatch'
import { DispatchInputError } from '@/services/checkSheetDispatch/errors'
import type { DispatchCreateInput, DispatchCreatePage } from '@/services/checkSheetDispatch/types'
import { DispatchCreateView } from '@/views/checkSheet/dispatches/[checkSheetId]/new/page'
import type { DispatchCreateViewProps } from '@/views/checkSheet/dispatches/[checkSheetId]/new/types'
import { DispatchFormError } from './errors'
import type { DispatchCreateForm } from './types'
import { readDispatchCreateForm, validateDispatchForm, validateDispatchParams } from './validation'

export function checkSheetDispatchController(service: CheckSheetDispatchService): Hono<AuthenticatedEnv> {
  const app: Hono<AuthenticatedEnv> = new Hono()

  async function renderForm(c: Context<AuthenticatedEnv>, checkSheetId: string, values?: DispatchCreateForm, error?: string): Promise<Response> {
    const page: DispatchCreatePage = await service.getCreatePage(checkSheetId, c.var.currentUser)
    const viewProps: DispatchCreateViewProps = { ...page, checkSheetId, values, error }
    return c.render(DispatchCreateView(viewProps), { title: '配布を作成' })
  }

  app.onError(async (error, c): Promise<Response> => {
    if (error instanceof DispatchFormError) {
      c.status(400)
      return renderForm(c, error.checkSheetId, error.form, error.message)
    }
    const checkSheetId: string | undefined = c.req.param('checkSheetId')
    if (error instanceof DispatchInputError && checkSheetId) {
      const body: Record<string, unknown> = await c.req.parseBody({ all: true })
      c.status(400)
      return renderForm(c, checkSheetId, readDispatchCreateForm(body), error.message)
    }
    return handleError(error, c)
  })

  app.get('/:checkSheetId/new', validateDispatchParams, (c) => renderForm(c, c.req.valid('param').checkSheetId))
  app.post('/:checkSheetId', validateDispatchParams, validateDispatchForm, async (c): Promise<Response> => {
    const { checkSheetId } = c.req.valid('param')
    const input: DispatchCreateInput = c.req.valid('form')
    await service.create(checkSheetId, input, c.var.currentUser)
    return c.redirect(`/checkSheet/runs/${checkSheetId}`, 303)
  })

  return app
}
