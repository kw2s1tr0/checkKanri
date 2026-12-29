import styles from './errorPage.module.css'

type Props = { status: number }

export function GenericErrorView({ status }: Props) {
  return (
    <main class={styles.errorPage}>
      <h1>エラーが発生しました</h1>
      <p>HTTPステータス： {status}</p>
    </main>
  )
}
