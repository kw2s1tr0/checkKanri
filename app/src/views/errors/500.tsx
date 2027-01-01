import type { JSX } from 'hono/jsx/jsx-runtime'
// biome-ignore lint/correctness/noUnresolvedImports: CSS Modulesの既定エクスポートはViteが生成する。
import styles from './errorPage.module.css'

/** サーバー側の問題で処理できなかったことを案内する。 */
export function InternalServerErrorView(): JSX.Element {
  return (
    <main class={styles.errorPage}>
      <h1>サーバーでエラーが発生しました</h1>
      <p>HTTPステータス： 500</p>
      <p>しばらくしてから、もう一度お試しください。</p>
    </main>
  )
}
