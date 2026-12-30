import type { JSX } from 'hono/jsx/jsx-runtime'
import styles from './errorPage.module.css'

export function NotFoundView(): JSX.Element {
  return (
    <main class={styles.errorPage}>
      <h1>ページが見つかりません</h1>
      <p>HTTPステータス： 404</p>
      <p>URL を確認してください。</p>
    </main>
  )
}
