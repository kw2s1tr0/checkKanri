import type { Context } from 'hono'
import { HTTPException } from 'hono/http-exception'

export function handleNotFound(c: Context): Response {
  return redirectToErrorPage(c, '/errors/404')
}

export function handleError(exception: Error, c: Context): Response {
  if (exception instanceof HTTPException) {
    return redirectToErrorPage(c, `/errors/${exception.status}`)
  }

  console.error('HTTP request failed', { url: c.req.url, status: 500, exception })
  return redirectToErrorPage(c, '/errors/500')
}

/** エラー時は、部分描画のリクエストでもページ全体を移動させる。 */
function redirectToErrorPage(c: Context, path: string): Response {
  if (c.req.header('HX-Request') === 'true' && c.req.header('HX-History-Restore-Request') !== 'true') {
    return c.body(null, 204, { 'HX-Redirect': path, 'Cache-Control': 'no-store' })
  }
  return c.redirect(path, 303)
}
