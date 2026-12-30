import { Hono } from 'hono'
import type { CheckSheetRunPage, CheckSheetService } from '@/services/checkSheet/types'
import { CheckSheetRunView } from '@/views/checkSheet'
import type { CheckSheetRunViewProps } from '@/views/checkSheet/types'
import type { CheckSheetParams } from './types'
import { validateCheckSheetParams } from './validation'

/** `/checkSheet` にマウントする、実行と各階層の HTML 表示ルート。 */
export function checkSheetController(service: CheckSheetService): Hono {
  const app: Hono = new Hono()

  app.on('GET', ['/:runId', '/:runId/:nodeId'], validateCheckSheetParams, async (c): Promise<Response> => {
    const { runId, nodeId }: CheckSheetParams = c.req.valid('param')
    const page: CheckSheetRunPage | null = await service.getRunPage(runId, nodeId)
    if (!page) {
      return c.notFound()
    }

    const viewProps: CheckSheetRunViewProps = { runId, parentId: nodeId, ...page }
    return c.render(CheckSheetRunView(viewProps), { title: viewProps.sheetName })
  })

  return app
}
