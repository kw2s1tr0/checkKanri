import { Hono, type Context, type MiddlewareHandler } from 'hono'
import type { z } from 'zod'
import type { AuthenticatedEnv } from '@/context/types'
import type { CheckSheetService } from '@/services/checkSheet'
import { CheckSheetCreateResult, type CheckSheetAdminCandidate, type CheckSheetCreateInput, type CheckSheetListItem, type CheckSheetRunListPage, type CheckSheetRunPage } from '@/services/checkSheet/types'
import { CheckSheetContentView, CheckSheetRunView } from '@/views/checkSheet/[runId]/page'
import type { CheckSheetRunViewProps } from '@/views/checkSheet/[runId]/types'
import { CheckSheetListView } from '@/views/checkSheet/list/page'
import { CheckSheetCreateView } from '@/views/checkSheet/new/page'
import type { CheckSheetCreateViewProps } from '@/views/checkSheet/new/types'
import { CheckSheetRunListView } from '@/views/checkSheet/runs/[checkSheetId]/page'
import type { CheckSheetParams, CheckSheetRunListParams } from './types'
import { checkSheetCreateSchema, validateCheckSheetParams, validateCheckSheetRunListParams } from './validation'

/** チェックシートの一覧・作成と、実行の表示を扱うルート。 */
export function checkSheetController(service: CheckSheetService, requireLogin: MiddlewareHandler<AuthenticatedEnv>): Hono {
  const app: Hono = new Hono()

  async function renderCreateForm(c: Context, body?: Record<string, unknown>, error?: string): Promise<Response> {
    const adminCandidates: CheckSheetAdminCandidate[] = await service.getSheetAdminCandidates()
    const viewProps: CheckSheetCreateViewProps = {
      adminCandidates,
      values: body && {
        name: typeof body.name === 'string' ? body.name : '',
        description: typeof body.description === 'string' ? body.description : '',
        adminUserId: typeof body.adminUserId === 'string' ? body.adminUserId : '',
      },
      error,
    }
    return c.render(CheckSheetCreateView(viewProps), { title: 'チェックシート作成' })
  }

  app.get('/list', async (c): Promise<Response> => {
    const sheets: CheckSheetListItem[] = await service.getSheetList()
    return c.render(CheckSheetListView({ sheets }), { title: 'チェックシート一覧' })
  })

  app.get('/new', requireLogin, (c): Promise<Response> => renderCreateForm(c))

  app.post('/', requireLogin, async (c): Promise<Response> => {
    const body: Record<string, unknown> = await c.req.parseBody({ all: true })
    const parsed: z.ZodSafeParseResult<CheckSheetCreateInput> = checkSheetCreateSchema.safeParse(body)
    if (!parsed.success) {
      c.status(400)
      return renderCreateForm(c, body, parsed.error.issues[0]?.message ?? '入力内容を確認してください。')
    }

    const input: CheckSheetCreateInput = parsed.data
    const result: CheckSheetCreateResult = await service.createSheet(input, c.var.currentUser.id)
    if (result === CheckSheetCreateResult.NameTaken) {
      c.status(409)
      return renderCreateForm(c, body, '同じ名前のチェックシートが既にあります。')
    }

    if (result === CheckSheetCreateResult.InvalidAdmin) {
      c.status(400)
      return renderCreateForm(c, body, '選択したユーザーは管理者に設定できません。')
    }

    return c.redirect('/checkSheet/list', 303)
  })

  app.get('/runs/:checkSheetId', validateCheckSheetRunListParams, async (c): Promise<Response> => {
    const { checkSheetId }: CheckSheetRunListParams = c.req.valid('param')
    const page: CheckSheetRunListPage | null = await service.getRunList(checkSheetId)
    if (!page) {
      return c.notFound()
    }

    return c.render(CheckSheetRunListView({ checkSheetId, ...page }), { title: `${page.sheetName}の実行一覧` })
  })

  app.on('GET', ['/:runId', '/:runId/:nodeId'], validateCheckSheetParams, async (c): Promise<Response> => {
    const { runId, nodeId }: CheckSheetParams = c.req.valid('param')
    const page: CheckSheetRunPage | null = await service.getRunPage(runId, nodeId)
    if (!page) {
      return c.notFound()
    }

    const stagedSelection: string | undefined = c.req.query('stageId')
    const initialStageId: string | null = page.stages.find(({ id }) => id === stagedSelection)?.id ?? page.initialStageId
    const viewProps: CheckSheetRunViewProps = { runId, parentId: nodeId, ...page, initialStageId }
    if (c.var.isHtmxPartialRequest) {
      return c.html(CheckSheetContentView(viewProps))
    }

    return c.render(CheckSheetRunView(viewProps), { title: viewProps.sheetName })
  })

  return app
}
