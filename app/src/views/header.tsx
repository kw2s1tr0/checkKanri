import { useRequestContext } from 'hono/jsx-renderer'
import type { CurrentUser } from '@/context/types'
import type { JSX } from 'hono/jsx/jsx-runtime'

export function Header(): JSX.Element {
  const currentUser: CurrentUser | null = useRequestContext().var.currentUser
  return (
    <header>
      <strong>checkKanri</strong>{' '}
      <a href="/checkSheet/list">チェックシート一覧</a>{' '}
      {currentUser ? (
        <form method="post" action="/login/logout" style={{ display: 'inline' }}>
          <span>{currentUser.name}</span>{' '}
          <button type="submit">ログアウト</button>
        </form>
      ) : <a href="/login">ログイン</a>}
    </header>
  )
}
