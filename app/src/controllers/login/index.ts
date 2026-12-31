import { Hono, type Context } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { HTTPException } from 'hono/http-exception'
import { sessionCookieName } from '@/middleware/requireLogin'
import type { LoginService } from '@/services/login'
import { LoginResult, type LoginOutcome, type OidcLoginRequest } from '@/services/login/types'
import { LoginView } from '@/views/login/page'
import type { LoginViewProps } from '@/views/login/types'
import type { DemoLoginForm } from './types'

const oidcCookieName: string = 'checkkanri_oidc'

export function loginController(service: LoginService, secureCookies: boolean): Hono {
  const app: Hono = new Hono()
  const sessionCookie = { path: '/', httpOnly: true, sameSite: 'Lax' as const, secure: secureCookies }
  const oidcCookie = { ...sessionCookie, path: '/login' }

  async function renderLogin(c: Context, error?: string): Promise<Response> {
    c.header('Cache-Control', 'no-store')
    const props: LoginViewProps = { oidcAvailable: service.oidcAvailable, demoUsers: await service.getDemoUsers(), error }
    return c.render(LoginView(props), { title: 'ログイン' })
  }

  async function finishLogin(c: Context, outcome: LoginOutcome): Promise<Response> {
    c.header('Cache-Control', 'no-store')
    if (outcome.result !== LoginResult.SignedIn) {
      c.status(outcome.result === LoginResult.UnknownUser ? 403 : 400)
      return renderLogin(c, outcome.result === LoginResult.UnknownUser
        ? '有効な業務ユーザーが見つかりません。'
        : 'ログインできませんでした。もう一度お試しください。')
    }

    const previous: string | undefined = getCookie(c, sessionCookieName)
    if (previous) {
      await service.logout(previous)
    }
    setCookie(c, sessionCookieName, outcome.session.token, { ...sessionCookie, maxAge: outcome.session.maxAge })
    return c.redirect('/checkSheet/list', 303)
  }

  app.get('/', (c): Promise<Response> => renderLogin(c))

  app.get('/oidc', async (c): Promise<Response> => {
    const request: OidcLoginRequest | null = await service.beginOidc()
    if (request === null) {
      return c.notFound()
    }
    c.header('Cache-Control', 'no-store')
    setCookie(c, oidcCookieName, request.token, { ...oidcCookie, maxAge: request.maxAge })
    return c.redirect(request.url.href, 303)
  })

  app.get('/callback', async (c): Promise<Response> => {
    c.header('Referrer-Policy', 'no-referrer')
    const token: string | undefined = getCookie(c, oidcCookieName)
    deleteCookie(c, oidcCookieName, oidcCookie)
    if (!token) {
      return finishLogin(c, { result: LoginResult.InvalidResponse })
    }
    const outcome: LoginOutcome = await service.completeOidc(token, new URL(c.req.url).searchParams)
    return finishLogin(c, outcome)
  })

  app.post('/demo', async (c): Promise<Response> => {
    if (!service.demoAvailable) {
      return c.notFound()
    }
    const employeeCode: FormDataEntryValue | null = (await c.req.formData()).get('employeeCode')
    if (typeof employeeCode !== 'string') {
      throw new HTTPException(400)
    }
    const form: DemoLoginForm = { employeeCode }
    return finishLogin(c, await service.completeDemo(form.employeeCode))
  })

  app.post('/logout', async (c): Promise<Response> => {
    const token: string | undefined = getCookie(c, sessionCookieName)
    if (token) {
      await service.logout(token)
    }
    c.header('Cache-Control', 'no-store')
    deleteCookie(c, sessionCookieName, sessionCookie)
    return c.redirect('/login', 303)
  })

  return app
}
