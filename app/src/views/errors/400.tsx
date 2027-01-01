import type { JSX } from 'hono/jsx/jsx-runtime'
// biome-ignore lint/correctness/noUnresolvedImports: CSS Modulesの既定エクスポートはViteが生成する。
import styles from './errorPage.module.css'

/** 入力内容やURLの確認を案内する400画面を表示する。 */
export function BadRequestView(): JSX.Element {
  return (
    <main class={styles.errorPage}>
      <h1>リクエストを処理できません</h1>
      <p>HTTPステータス： 400</p>
      <p>入力内容やURLを確認してください。</p>
    </main>
  )
}
