import { type Context, Hono } from 'hono'
import type { StatusCode } from 'hono/utils/http-status'
import { HttpStatus } from '@/http/status'
import { BadRequestView } from '@/views/errors/400'
import { NotFoundView } from '@/views/errors/404'
import { InternalServerErrorView } from '@/views/errors/500'
import { GenericErrorView } from '@/views/errors/generic'

/** 専用の400・404・500画面と、その他のHTTPエラー画面を登録する。 */
export function errorPageController(): Hono {
  const app: Hono = new Hono()

  // URLや入力内容の確認を促す画面を400で返す。
  app.get('/400', (c: Context): Response => {
    c.status(HttpStatus.BadRequest)
    // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
    return c.render(BadRequestView(), { title: 'リクエストを処理できません' })
  })

  // ページが見つからないときの案内を404で返す。
  app.get('/404', (c: Context): Response => {
    c.status(HttpStatus.NotFound)
    return c.render(NotFoundView(), { title: 'ページが見つかりません' })
  })

  // サーバーエラー時の案内を500で返す。
  app.get('/500', (c: Context): Response => {
    c.status(HttpStatus.InternalServerError)
    // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
    return c.render(InternalServerErrorView(), { title: 'サーバーでエラーが発生しました' })
  })

  // 専用画面のない4xx・5xxは、指定されたステータスで汎用画面を返す。
  app.get('/:status{[45][0-9][0-9]}', (c): Response => {
    const status = Number(c.req.param('status')) as StatusCode
    c.status(status)
    return c.render(GenericErrorView({ status }), { title: `エラー ${status}` })
  })

  return app
}
