import { type Context, Hono } from 'hono'
import type { StatusCode } from 'hono/utils/http-status'
import { httpStatus } from '@/http/status'
import { BadRequestView } from '@/views/errors/400'
import { NotFoundView } from '@/views/errors/404'
import { InternalServerErrorView } from '@/views/errors/500'
import { GenericErrorView } from '@/views/errors/generic'

/** 専用の400・404・500画面と、その他のHTTPエラー画面を登録する。 */
export function errorPageController(): Hono {
  const app: Hono = new Hono()

  app.get('/400', (c: Context): Response => {
    c.status(httpStatus.badRequest)
    // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
    return c.render(BadRequestView(), { title: 'リクエストを処理できません' })
  })

  app.get('/404', (c: Context): Response => {
    c.status(httpStatus.notFound)
    return c.render(NotFoundView(), { title: 'ページが見つかりません' })
  })

  app.get('/500', (c: Context): Response => {
    c.status(httpStatus.internalServerError)
    // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
    return c.render(InternalServerErrorView(), { title: 'サーバーでエラーが発生しました' })
  })

  app.get('/:status{[45][0-9][0-9]}', (c): Response => {
    const status = Number(c.req.param('status')) as StatusCode
    c.status(status)
    return c.render(GenericErrorView({ status }), { title: `エラー ${status}` })
  })

  return app
}
