import { Hono } from 'hono'
import type { CheckSheetRunPage, CheckSheetService } from '@/services/checkSheet/types'
import { CheckSheetContentView, CheckSheetRunView } from '@/views/checkSheet'
import type { CheckSheetRunViewProps } from '@/views/checkSheet/types'
import type { CheckSheetParams } from './types'
import { validateCheckSheetParams } from './validation'

/** チェックシートのページ全体と、HTMX用の左右の欄を返すルート。 */
export function checkSheetController(service: CheckSheetService): Hono {
  const app: Hono = new Hono()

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
