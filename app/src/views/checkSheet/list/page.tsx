import type { JSX } from 'hono/jsx/jsx-runtime'
// biome-ignore lint/correctness/noUnresolvedImports: CSS Modulesの既定エクスポートはViteが生成する。
import styles from '@/views/list.module.css'
import type { CheckSheetListViewProps } from './types'

/** 配布の有無を問わず、登録されているチェックシートを表示する。 */
export function CheckSheetListView({ sheets, canCreate }: CheckSheetListViewProps): JSX.Element {
  return (
    <main class={styles.checkSheet}>
      <h1>チェックシート一覧</h1>
      {canCreate === true && (
        <p>
          <a href="/checkSheet/new">チェックシートを作成</a>
        </p>
      )}
      {sheets.length === 0 ? (
        <p>チェックシートはまだありません。</p>
      ) : (
        <div class={styles.list}>
          <table>
            <thead>
              <tr>
                <th scope="col">シート名</th>
                <th scope="col">説明</th>
              </tr>
            </thead>
            <tbody>
              {sheets.map((sheet) => (
                <tr key={sheet.id}>
                  <th scope="row">
                    <a href={`/checkSheet/runs/${sheet.id}`}>{sheet.name}</a>
                  </th>
                  <td>{sheet.description ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  )
}
