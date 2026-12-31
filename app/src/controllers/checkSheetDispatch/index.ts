import { Hono, type Context, type MiddlewareHandler } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { validator } from 'hono/validator'
import type { AuthenticatedEnv } from '@/context/types'
import type { CheckSheetDispatchService } from '@/services/checkSheetDispatch'
import { DispatchCreateResult, type DispatchCreateInput, type DispatchCreateOutcome, type DispatchCreatePage } from '@/services/checkSheetDispatch/types'
import { DispatchCreateView } from '@/views/checkSheet/dispatches/[checkSheetId]/new/page'
import type { DispatchCreateViewProps } from '@/views/checkSheet/dispatches/[checkSheetId]/new/types'
import type { DispatchCreateForm } from './types'
import { dispatchCheckSheetIdSchema, dispatchCreateSchema } from './validation'

function readForm(body: FormData): DispatchCreateForm {
  const strings = (key: string): string[] => body.getAll(key).filter((value): value is string => typeof value === 'string')
  const sections: string[] = strings('questionSection')
  const types: string[] = strings('questionType')
  const required: string[] = strings('questionRequired')
  const choices: string[] = strings('choices')
  const optionalChoices: string[] = strings('optionalChoices')
  const requiredChoices: string[] = strings('requiredChoices')
  const roles: string[] = strings('stageRole')
  const form: DispatchCreateForm = {
    name: strings('name')[0] ?? '',
    dueAt: strings('dueAt')[0] ?? '',
    userIds: strings('userIds'),
    organizationIds: strings('organizationIds'),
    questions: strings('questionLabel').map((label, index) => ({
      label, section: sections[index] ?? '', answerType: types[index] ?? '', required: required[index] ?? '',
      choices: choices[index] ?? '', optionalChoices: optionalChoices[index] ?? '', requiredChoices: requiredChoices[index] ?? '',
    })),
    stages: strings('stageName').map((name, index) => ({
      name, memberIds: strings(`stageMember-${index}`), roleId: roles[index] ?? '',
    })),
  }
  return form
}

export function checkSheetDispatchController(
  service: CheckSheetDispatchService,
  requireLogin: MiddlewareHandler<AuthenticatedEnv>,
  requireSheetAdmin: MiddlewareHandler<AuthenticatedEnv>,
): Hono {
  const app: Hono = new Hono()
  const validateId = validator('param', (value) => {
    const params = dispatchCheckSheetIdSchema.safeParse(value)
    if (!params.success) {
      throw new HTTPException(400)
    }
    return params.data
  })

  async function renderForm(c: Context, checkSheetId: string, values?: DispatchCreateForm, error?: string): Promise<Response> {
    const page: DispatchCreatePage | null = await service.getCreatePage(checkSheetId)
    if (page === null) {
      return c.notFound()
    }
    const viewProps: DispatchCreateViewProps = { ...page, checkSheetId, values, error }
    return c.render(DispatchCreateView(viewProps), { title: '配布を作成' })
  }

  app.get('/:checkSheetId/new', validateId, requireLogin, requireSheetAdmin, (c) => renderForm(c, c.req.valid('param').checkSheetId))
  app.post('/:checkSheetId', validateId, requireLogin, requireSheetAdmin, async (c): Promise<Response> => {
    const { checkSheetId } = c.req.valid('param')
    const values: DispatchCreateForm = readForm(await c.req.formData())
    const parsed = dispatchCreateSchema.safeParse(values)
    if (!parsed.success) {
      c.status(400)
      return renderForm(c, checkSheetId, values, parsed.error.issues[0]?.message)
    }

    const input: DispatchCreateInput = parsed.data
    const outcome: DispatchCreateOutcome = await service.create(checkSheetId, input, c.var.currentUser.id)
    if (outcome.result === DispatchCreateResult.SheetNotFound) {
      return c.notFound()
    }
    if (outcome.result === DispatchCreateResult.Invalid) {
      c.status(400)
      return renderForm(c, checkSheetId, values, outcome.message)
    }
    return c.redirect(`/checkSheet/runs/${checkSheetId}`, 303)
  })

  return app
}
