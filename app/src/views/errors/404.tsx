import styles from './errorPage.module.css'

export function NotFoundView() {
  return (
    <main class={styles.errorPage}>
      <h1>ページが見つかりません</h1>
      <p>HTTPステータス： 404</p>
      <p>URL を確認してください。</p>
    </main>
  )
}
