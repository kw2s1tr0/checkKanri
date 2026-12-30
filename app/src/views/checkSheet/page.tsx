import type { JSX } from 'hono/jsx/jsx-runtime'
import type { CheckSheetRunListViewProps } from './types'
import styles from './page.module.css'

const statusLabels: Record<CheckSheetRunListViewProps['runs'][number]['status'], string> = {
  DRAFT: '下書き',
  IN_PROGRESS: '進行中',
  COMPLETED: '完了',
}

/** 実行の対象と進捗を表示し、チェックシートの詳細へ移動できるようにする。 */
export function CheckSheetRunListView({ runs }: CheckSheetRunListViewProps): JSX.Element {
  return (
    <main class={styles.checkSheet}>
      <h1>チェックシート実行一覧</h1>
      {runs.length === 0 ? <p>チェックシートの実行はまだありません。</p> : (
        <div class={styles.runList}>
          <table>
            <thead>
              <tr>
                <th scope="col">シート名</th>
                <th scope="col">配布名</th>
                <th scope="col">対象</th>
                <th scope="col">進捗</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((run) => (
                <tr key={run.id}>
                  <th scope="row"><a href={`/checkSheet/${run.id}`}>{run.sheetName}</a></th>
                  <td>{run.dispatchName}</td>
                  <td>{run.targetName ?? '未指定'}</td>
                  <td>{statusLabels[run.status]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  )
}
