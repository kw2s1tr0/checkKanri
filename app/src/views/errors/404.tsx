import type { JSX } from 'hono/jsx/jsx-runtime'
// biome-ignore lint/correctness/noUnresolvedImports: CSS Modulesの既定エクスポートはViteが生成する。
import styles from './errorPage.module.css'

/** 指定されたページが見つからないことを案内する。 */
export function NotFoundView(): JSX.Element {
  return (
    <main class={styles.errorPage}>
      <h1>ページが見つかりません</h1>
      <p>HTTPステータス： 404</p>
      <p>URL を確認してください。</p>
    </main>
  )
}
