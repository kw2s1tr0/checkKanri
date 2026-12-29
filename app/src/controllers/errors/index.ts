import { Hono } from 'hono'
import type { StatusCode } from 'hono/utils/http-status'
import { BadRequestView } from '@/views/errors/400'
import { NotFoundView } from '@/views/errors/404'
import { InternalServerErrorView } from '@/views/errors/500'
import { GenericErrorView } from '@/views/errors/generic'

export function errorPageController() {
  const app = new Hono()

  app.get('/400', (c) => {
    c.status(400)
    return c.render(BadRequestView(), { title: 'リクエストを処理できません' })
  })

  app.get('/404', (c) => {
    c.status(404)
    return c.render(NotFoundView(), { title: 'ページが見つかりません' })
  })

  app.get('/500', (c) => {
    c.status(500)
    return c.render(InternalServerErrorView(), { title: 'サーバーでエラーが発生しました' })
  })

  app.get('/:status{[45][0-9][0-9]}', (c) => {
    const status = Number(c.req.param('status')) as StatusCode
    c.status(status)
    return c.render(GenericErrorView({ status }), { title: `エラー ${status}` })
  })

  return app
}
