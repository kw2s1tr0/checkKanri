import styles from './errorPage.module.css'

export function BadRequestView() {
  return (
    <main class={styles.errorPage}>
      <h1>リクエストを処理できません</h1>
      <p>HTTPステータス： 400</p>
      <p>入力内容やURLを確認してください。</p>
    </main>
  )
}
