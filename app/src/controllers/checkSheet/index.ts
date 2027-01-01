import { type Context, Hono } from 'hono'
import type { AuthenticatedEnv } from '@/context/types'
import type { CheckSheetAccess } from '@/domain/checkSheetAccess/entity'
import { handleError } from '@/handlers/errors'
import { httpStatus } from '@/http/status'
import { requireSystemAdmin } from '@/middleware/checkSheetAuthorization'
import type { CheckSheetService } from '@/services/checkSheet'
import { CheckSheetCreateInputError } from '@/services/checkSheet/errors'
import type {
  CheckSheetAdminCandidate,
  CheckSheetCreateInput,
  CheckSheetListItem,
  CheckSheetRunListPage,
  CheckSheetRunPage,
} from '@/services/checkSheet/types'
import type { CheckSheetAccessService } from '@/services/checkSheetAccess'
import { CheckSheetContentView, CheckSheetRunView } from '@/views/checkSheet/[runId]/page'
import type { CheckSheetRunViewProps } from '@/views/checkSheet/[runId]/types'
import { CheckSheetListView } from '@/views/checkSheet/list/page'
import type { CheckSheetListViewProps } from '@/views/checkSheet/list/types'
import { CheckSheetCreateView } from '@/views/checkSheet/new/page'
import type { CheckSheetCreateViewProps } from '@/views/checkSheet/new/types'
import { CheckSheetRunListView } from '@/views/checkSheet/runs/[checkSheetId]/page'
import type { CheckSheetRunListViewProps } from '@/views/checkSheet/runs/[checkSheetId]/types'
import { CheckSheetCreateFormError } from './errors'
import type { CheckSheetCreateForm, CheckSheetParams, CheckSheetRunListParams } from './types'
import {
  readCheckSheetCreateForm,
  validateCheckSheetCreateForm,
  validateCheckSheetParams,
  validateCheckSheetRunListParams,
  validateCheckSheetStageQuery,
} from './validation'

/** チェックシートの一覧・作成と、実行の表示を扱うルート。 */
export function checkSheetController(
  service: CheckSheetService,
  accessService: CheckSheetAccessService,
): Hono<AuthenticatedEnv> {
  const app: Hono<AuthenticatedEnv> = new Hono()

  /** 管理者候補と入力済みの値を使って作成フォームを描画する。 */
  async function renderCreateForm(
    c: Context,
    values?: CheckSheetCreateForm,
    error?: string,
  ): Promise<Response> {
    const adminCandidates: CheckSheetAdminCandidate[] = await service.getSheetAdminCandidates()
    const viewProps: CheckSheetCreateViewProps = {
      adminCandidates,
      values,
      error,
    }
    return c.render(CheckSheetCreateView(viewProps), { title: 'チェックシート作成' })
  }

  // 作成時の入力エラーは、入力値と理由を添えてフォームを再表示する。
  app.onError(async (error, c): Promise<Response> => {
    if (error instanceof CheckSheetCreateFormError) {
      c.status(httpStatus.badRequest)
      return renderCreateForm(c, error.form, error.message)
    }
    if (error instanceof CheckSheetCreateInputError) {
      const body: Record<string, unknown> = await c.req.parseBody({ all: true })
      c.status(error.status)
      return renderCreateForm(c, readCheckSheetCreateForm(body), error.message)
    }
    return handleError(error, c)
  })

  // ログインユーザーが閲覧できるチェックシートを一覧に表示する。
  app.get('/list', async (c): Promise<Response> => {
    const [sheets, authorization]: [CheckSheetListItem[], CheckSheetAccess] = await Promise.all([
      service.getSheetList(),
      accessService.getAccess(c.var.currentUser),
    ])
    const viewProps: CheckSheetListViewProps = {
      sheets: sheets.filter(({ id }) => authorization.canViewSheet(id)),
      canCreate: authorization.canCreateSheet(),
    }
    return c.render(CheckSheetListView(viewProps), { title: 'チェックシート一覧' })
  })

  // 全体管理者に、最初のチェックシート管理者を選べる作成フォームを表示する。
  app.get('/new', requireSystemAdmin, (c): Promise<Response> => renderCreateForm(c))

  // 入力を検証してシートと最初の管理者を登録し、一覧に戻る。
  app.post('/', requireSystemAdmin, async (c): Promise<Response> => {
    const body: Record<string, unknown> = await c.req.parseBody({ all: true })
    const input: CheckSheetCreateInput = validateCheckSheetCreateForm(body)
    await service.createSheet(input, c.var.currentUser.id)
    return c.redirect('/checkSheet/list', httpStatus.seeOther)
  })

  // 指定のシートに属する実行のうち、閲覧権限があるものを表示する。
  app.get('/runs/:checkSheetId', validateCheckSheetRunListParams, async (c): Promise<Response> => {
    const { checkSheetId }: CheckSheetRunListParams = c.req.valid('param')
    const authorization: CheckSheetAccess = await accessService.getAccess(c.var.currentUser, {
      checkSheetId,
    })
    if (!authorization.canViewSheet(checkSheetId)) {
      return c.notFound()
    }
    const page: CheckSheetRunListPage | null = await service.getRunList(checkSheetId)
    if (!page) {
      return c.notFound()
    }

    const viewProps: CheckSheetRunListViewProps = {
      ...page,
      checkSheetId,
      runs: page.runs.filter(({ id }) => authorization.canViewRun(id)),
      canDispatch: authorization.canDispatch(checkSheetId),
    }
    return c.render(CheckSheetRunListView(viewProps), { title: `${page.sheetName}の実行一覧` })
  })

  // 実行の指定階層を表示する。HTMXでの階層移動では、差し替える左右の欄を返す。
  app.get(
    '/:runId/:nodeId?',
    validateCheckSheetParams,
    validateCheckSheetStageQuery,
    async (c): Promise<Response> => {
      const { runId, nodeId }: CheckSheetParams = c.req.valid('param')
      const authorization: CheckSheetAccess = await accessService.getAccess(c.var.currentUser, {
        runId,
      })
      if (!authorization.canViewRun(runId)) {
        return c.notFound()
      }
      const page: CheckSheetRunPage | null = await service.getRunPage(runId, nodeId)
      if (!page) {
        return c.notFound()
      }

      const { stageId: stagedSelection } = c.req.valid('query')
      const editableStageIds: string[] = authorization.editableStages(runId, page.editableStageIds)
      const initialStageId: string | null =
        page.stages.find(({ id }) => id === stagedSelection)?.id ??
        editableStageIds[0] ??
        page.initialStageId
      const viewProps: CheckSheetRunViewProps = {
        runId,
        parentId: nodeId,
        ...page,
        initialStageId,
        editableStageIds,
      }
      if (c.var.isHtmxPartialRequest) {
        return c.html(CheckSheetContentView(viewProps))
      }

      return c.render(CheckSheetRunView(viewProps), { title: viewProps.sheetName })
    },
  )

  return app
}
