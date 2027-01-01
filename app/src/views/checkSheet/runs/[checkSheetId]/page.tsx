import type { JSX } from 'hono/jsx/jsx-runtime'
// biome-ignore lint/correctness/noUnresolvedImports: CSS Modulesの既定エクスポートはViteが生成する。
import styles from '@/views/list.module.css'
import type { CheckSheetRunListViewProps } from './types'

const statusLabels: Record<CheckSheetRunListViewProps['runs'][number]['status'], string> = {
  DRAFT: '下書き',
  SCHEDULED: '開始前',
  IN_PROGRESS: '進行中',
  COMPLETED: '完了',
}

/** 実行の対象と進捗を表示し、チェックシートの詳細へ移動できるようにする。 */
export function CheckSheetRunListView({
  checkSheetId,
  sheetName,
  runs,
  canDispatch,
}: CheckSheetRunListViewProps): JSX.Element {
  return (
    <main class={styles.checkSheet}>
      <h1>{sheetName}の実行一覧</h1>
      {canDispatch === true && (
        <p>
          <a href={`/checkSheet/dispatches/${checkSheetId}/new`}>配布を作成</a>
        </p>
      )}
      {runs.length === 0 ? (
        <p>チェックシートの実行はまだありません。</p>
      ) : (
        <div class={styles.list}>
          <table>
            <thead>
              <tr>
                <th scope="col">配布名</th>
                <th scope="col">対象</th>
                <th scope="col">進捗</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((run) => (
                <tr key={run.id}>
                  <th scope="row">
                    <a href={`/checkSheet/${run.id}`}>{run.dispatchName}</a>
                  </th>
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
