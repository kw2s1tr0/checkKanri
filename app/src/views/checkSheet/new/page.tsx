import type { JSX } from 'hono/jsx/jsx-runtime'
import styles from './page.module.css'
import type { CheckSheetCreateViewProps } from './types'

/** チェックシートの名前と説明を入力し、最初の管理者を選ぶ。 */
export function CheckSheetCreateView({ adminCandidates, values, error }: CheckSheetCreateViewProps): JSX.Element {
  const selectedAdminId: string | undefined = adminCandidates.find((candidate) => candidate.id === values?.adminUserId)?.id
  return (
    <main class={styles.page}>
      <h1>チェックシート作成</h1>
      <form class={styles.form} method="post" action="/checkSheet">
        {error && <p role="alert">{error}</p>}
        <p>
          <label for="sheet-name">シート名（必須）</label>
          <input id="sheet-name" name="name" type="text" value={values?.name} maxlength={255} required />
        </p>
        <p>
          <label for="sheet-description">説明（任意）</label>
          <textarea id="sheet-description" name="description" rows={4}>{'\n'}{values?.description}</textarea>
        </p>
        <p>
          <label for="sheet-admin">最初のチェックシート管理者（必須）</label>
          <select id="sheet-admin" name="adminUserId" required>
            <option value="" selected={selectedAdminId === undefined} disabled>
              {adminCandidates.length === 0 ? '選択できるユーザーがいません' : 'ユーザーを選択'}
            </option>
            {adminCandidates.map((candidate) => (
              <option key={candidate.id} value={candidate.id} selected={candidate.id === selectedAdminId}>
                {candidate.name}{candidate.employeeCode ? `（${candidate.employeeCode}）` : ''}
              </option>
            ))}
          </select>
        </p>
        <button type="submit" disabled={adminCandidates.length === 0}>作成</button>{' '}
        <a href="/checkSheet/list">一覧に戻る</a>
      </form>
    </main>
  )
}
