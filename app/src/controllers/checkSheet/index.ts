import { Hono } from 'hono'
import type { CheckSheetService } from '@/services/checkSheet'
import type { CheckSheetRunListItem, CheckSheetRunPage } from '@/services/checkSheet/types'
import { CheckSheetContentView, CheckSheetRunView } from '@/views/checkSheet/[runId]/page'
import type { CheckSheetRunViewProps } from '@/views/checkSheet/[runId]/types'
import { CheckSheetRunListView } from '@/views/checkSheet/page'
import type { CheckSheetParams } from './types'
import { validateCheckSheetParams } from './validation'

/** チェックシートの実行一覧、詳細ページ、HTMX用の部分表示を返すルート。 */
export function checkSheetController(service: CheckSheetService): Hono {
  const app: Hono = new Hono()

  app.get('/', async (c): Promise<Response> => {
    const runs: CheckSheetRunListItem[] = await service.getRunList()
    return c.render(CheckSheetRunListView({ runs }), { title: 'チェックシート実行一覧' })
  })

  async function getViewProps({ runId, nodeId }: CheckSheetParams): Promise<CheckSheetRunViewProps | null> {
    const page: CheckSheetRunPage | null = await service.getRunPage(runId, nodeId)
    if (!page) {
      return null
    }
    const viewProps: CheckSheetRunViewProps = { runId, parentId: nodeId, ...page }
    return viewProps
  }

  // 階層の移動で差し替える左右の欄を返す。
  app.on('GET', ['/htmx/:runId', '/htmx/:runId/:nodeId'], validateCheckSheetParams, async (c): Promise<Response> => {
    const viewProps: CheckSheetRunViewProps | null = await getViewProps(c.req.valid('param'))
    if (!viewProps) {
      return c.notFound()
    }
    return c.html(CheckSheetContentView(viewProps))
  })

  // 直接アクセスや履歴の復元で使うページ全体を返す。
  app.on('GET', ['/:runId', '/:runId/:nodeId'], validateCheckSheetParams, async (c): Promise<Response> => {
    const viewProps: CheckSheetRunViewProps | null = await getViewProps(c.req.valid('param'))
    if (!viewProps) {
      return c.notFound()
    }
    return c.render(CheckSheetRunView(viewProps), { title: viewProps.sheetName })
  })

  return app
}
