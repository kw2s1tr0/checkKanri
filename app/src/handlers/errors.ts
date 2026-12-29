import type { Context } from 'hono'
import { HTTPException } from 'hono/http-exception'

export function handleNotFound(c: Context) {
  return c.redirect('/errors/404', 303)
}

export function handleError(exception: Error, c: Context) {
  if (exception instanceof HTTPException) {
    return c.redirect(`/errors/${exception.status}`, 303)
  }

  console.error('HTTP request failed', { url: c.req.url, status: 500, exception })
  return c.redirect('/errors/500', 303)
}
