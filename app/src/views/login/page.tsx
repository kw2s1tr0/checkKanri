import type { JSX } from 'hono/jsx/jsx-runtime'
import type { LoginViewProps } from './types'

/** ボタンでデモユーザーを選べるログイン画面を表示する。 */
export function LoginView({ demoUsers, error }: LoginViewProps): JSX.Element {
  return (
    <main>
      <h1>デモログイン</h1>
      {Boolean(error) && <p role="alert">{error}</p>}
      {demoUsers.length > 0 ? (
        <form method="post" action="/dev/login">
          <ul>
            {demoUsers.map(({ id, name, employeeCode }) => (
              <li key={id}>
                <button type="submit" name="userId" value={id}>
                  {name}（{employeeCode}）
                </button>
              </li>
            ))}
          </ul>
        </form>
      ) : (
        <p>デモユーザーが登録されていません。</p>
      )}
    </main>
  )
}
