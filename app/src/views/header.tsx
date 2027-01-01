import type { JSX } from 'hono/jsx/jsx-runtime'
import { useRequestContext } from 'hono/jsx-renderer'
import type { CurrentUser } from '@/context/types'

/** チェックシート一覧へのリンクと、ログイン状態に応じた操作を表示する。 */
export function Header(): JSX.Element {
  const currentUser: CurrentUser | null = useRequestContext().var.currentUser
  return (
    <header>
      <strong>checkKanri</strong> <a href="/checkSheet/list">チェックシート一覧</a>{' '}
      {currentUser ? (
        <form method="post" action="/logout" class="logout-form">
          <span>{currentUser.name}</span> <button type="submit">ログアウト</button>
        </form>
      ) : (
        <a href="/dev/login">ログイン</a>
      )}
    </header>
  )
}
