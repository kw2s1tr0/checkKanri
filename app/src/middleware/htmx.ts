import type { MiddlewareHandler } from 'hono'

/** 部分HTMLのリクエストを判定し、HTML応答のキャッシュを区別する。 */
export const htmxMiddleware: MiddlewareHandler = async (c, next): Promise<void> => {
  // 履歴復元にはページ全体が必要なので、部分HTMLのリクエストから除く。
  const isHtmxPartialRequest: boolean =
    c.req.header('HX-Request') === 'true' && c.req.header('HX-History-Restore-Request') !== 'true'
  c.set('isHtmxPartialRequest', isHtmxPartialRequest)

  await next()

  if (c.res.headers.get('Content-Type')?.startsWith('text/html')) {
    c.header('Vary', 'HX-Request, HX-History-Restore-Request', { append: true })
  }
}
