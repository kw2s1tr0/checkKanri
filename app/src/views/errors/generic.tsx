import type { JSX } from 'hono/jsx/jsx-runtime'
// biome-ignore lint/correctness/noUnresolvedImports: CSS Modulesの既定エクスポートはViteが生成する。
import styles from './errorPage.module.css'

type Props = { status: number }

/** 共通のエラー画面にHTTPステータスを表示する。 */
export function GenericErrorView({ status }: Props): JSX.Element {
  return (
    <main class={styles.errorPage}>
      <h1>エラーが発生しました</h1>
      <p>HTTPステータス： {status}</p>
    </main>
  )
}
