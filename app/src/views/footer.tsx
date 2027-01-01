import type { JSX } from 'hono/jsx/jsx-runtime'

/** 全ページ共通のフッターを表示する。 */
export function Footer(): JSX.Element {
  return (
    <footer>
      <small>© checkKanri</small>
    </footer>
  )
}
