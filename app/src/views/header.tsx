import type { JSX } from 'hono/jsx/jsx-runtime'

export function Header(): JSX.Element {
  return <header><strong>checkKanri</strong>{' '}<a href="/checkSheet">実行一覧</a></header>
}
