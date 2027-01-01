import type { Context } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { httpStatus } from '@/http/status'

/** エラー時は、部分描画のリクエストでもページ全体を移動させる。 */
function redirectToErrorPage(c: Context, path: string): Response {
  if (c.var.isHtmxPartialRequest) {
    return c.body(null, httpStatus.noContent, { 'HX-Redirect': path, 'Cache-Control': 'no-store' })
  }
  return c.redirect(path, httpStatus.seeOther)
}

/** 該当するページがないリクエストを404画面に誘導する。 */
export function handleNotFound(c: Context): Response {
  return redirectToErrorPage(c, '/errors/404')
}

/** HTTP例外を対応する画面に誘導し、予期しない例外は元のURLとともに記録する。 */
export function handleError(exception: Error, c: Context): Response {
  if (exception instanceof HTTPException) {
    return redirectToErrorPage(c, `/errors/${exception.status}`)
  }

  // biome-ignore lint/suspicious/noConsole: 予期しない例外はサーバーのログに記録する。
  console.error('HTTP request failed', {
    url: c.req.url,
    status: httpStatus.internalServerError,
    exception,
  })
  return redirectToErrorPage(c, '/errors/500')
}
