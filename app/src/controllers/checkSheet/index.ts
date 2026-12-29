import { Hono } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { validator } from 'hono/validator'
import { z } from 'zod'
import type { CheckSheetService } from '@/services/checkSheet'

const checkSheetParams = z.object({
  runId: z.uuid(),
  nodeId: z.uuid().optional(),
})

const validateCheckSheetParams = validator('param', (value) => {
  const params = checkSheetParams.safeParse(value)
  if (!params.success) {
    throw new HTTPException(400)
  }

  return params.data
})

export function checkSheetController(service: CheckSheetService) {
  const app = new Hono()

  app.on('GET', ['/:runId', '/:runId/:nodeId'], validateCheckSheetParams, (c) => {
    const { runId, nodeId } = c.req.valid('param')
    const { title } = service.getPage(runId, nodeId)
    return c.render('', { title })
  })

  return app
}
