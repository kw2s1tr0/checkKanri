import type { JSX } from 'hono/jsx/jsx-runtime'
import type { LoginViewProps } from './types'

export function LoginView({ oidcAvailable, demoUsers, error }: LoginViewProps): JSX.Element {
  return (
    <main>
      <h1>ログイン</h1>
      {error && <p role="alert">{error}</p>}
      {oidcAvailable && <p><a href="/login/oidc">会社のアカウントでログイン</a></p>}
      {demoUsers.length > 0 && (
        <form method="post" action="/login/demo">
          <p><label>開発用ユーザー <select required name="employeeCode">
            <option value="">ユーザーを選択</option>
            {demoUsers.map(({ name, employeeCode }) => <option value={employeeCode}>{name}（{employeeCode}）</option>)}
          </select></label></p>
          <button type="submit">ログイン</button>
        </form>
      )}
      {!oidcAvailable && demoUsers.length === 0 && <p>ログインの接続先が設定されていません。</p>}
    </main>
  )
}
