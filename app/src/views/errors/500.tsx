import styles from './errorPage.module.css'

export function InternalServerErrorView() {
  return (
    <main class={styles.errorPage}>
      <h1>サーバーでエラーが発生しました</h1>
      <p>HTTPステータス： 500</p>
      <p>しばらくしてから、もう一度お試しください。</p>
    </main>
  )
}
