import type { JSX } from 'hono/jsx/jsx-runtime'
import styles from './errorPage.module.css'

type Props = { status: number }

export function GenericErrorView({ status }: Props): JSX.Element {
  return (
    <main class={styles.errorPage}>
      <h1>エラーが発生しました</h1>
      <p>HTTPステータス： {status}</p>
    </main>
  )
}
