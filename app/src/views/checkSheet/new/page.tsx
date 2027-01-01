import type { JSX } from 'hono/jsx/jsx-runtime'
import { checkSheetNameMaxLength } from '@/validation/checkSheetLimits'
// biome-ignore lint/correctness/noUnresolvedImports: CSS Modulesの既定エクスポートはViteが生成する。
import styles from './page.module.css'
import type { CheckSheetCreateViewProps } from './types'

/** チェックシートの名前と説明を入力し、最初の管理者を選ぶ。 */
export function CheckSheetCreateView({
  adminCandidates,
  values,
  error,
}: CheckSheetCreateViewProps): JSX.Element {
  const selectedAdminId: string | undefined = adminCandidates.find(
    (candidate) => candidate.id === values?.adminUserId,
  )?.id
  return (
    <main class={styles.page}>
      <h1>チェックシート作成</h1>
      <form class={styles.form} method="post" action="/checkSheet">
        {Boolean(error) && <p role="alert">{error}</p>}
        <p>
          <label>
            シート名（必須）
            <input
              name="name"
              type="text"
              value={values?.name}
              maxlength={checkSheetNameMaxLength}
              required={true}
            />
          </label>
        </p>
        <p>
          <label>
            説明（任意）
            <textarea name="description" rows={4}>
              {`\n${values?.description ?? ''}`}
            </textarea>
          </label>
        </p>
        <p>
          <label>
            最初のチェックシート管理者（必須）
            <select name="adminUserId" required={true}>
              <option value="" selected={selectedAdminId === undefined} disabled={true}>
                {/* biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。 */}
                {adminCandidates.length === 0 ? '選択できるユーザーがいません' : 'ユーザーを選択'}
              </option>
              {adminCandidates.map((candidate) => (
                <option
                  key={candidate.id}
                  value={candidate.id}
                  selected={candidate.id === selectedAdminId}
                >
                  {candidate.name}
                  {candidate.employeeCode ? `（${candidate.employeeCode}）` : ''}
                </option>
              ))}
            </select>
          </label>
        </p>
        <button type="submit" disabled={adminCandidates.length === 0}>
          作成
        </button>{' '}
        <a href="/checkSheet/list">一覧に戻る</a>
      </form>
    </main>
  )
}
