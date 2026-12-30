import type { JSX } from 'hono/jsx/jsx-runtime'
import { Script } from '@/views/components/Script'
import type { CheckSheetRunViewProps, CheckSheetViewItem } from './types'
import styles from './index.module.css'

/** 直下の項目を表示し、一覧から別の階層や右欄の質問に移動できるようにする。 */
export function CheckSheetRunView({
  runId, parentId, sheetName, dispatchName, versionNumber, upNodeId, items,
}: CheckSheetRunViewProps): JSX.Element {
  const runPath = `/checkSheet/${runId}`
  const upPath = upNodeId ? `${runPath}/${upNodeId}` : runPath
  const questions: CheckSheetViewItem[] = items.filter((item) => item.type === 'QUESTION')

  return (
    <main class={styles.checkSheet}>
      {/* シート名と、今回の実行が使う配布・版の情報 */}
      <h1>{sheetName}</h1>
      <dl class={styles.details}>
        <dt>配布名</dt>
        <dd>{dispatchName}</dd>
        <dt>版番号</dt>
        <dd>{versionNumber}</dd>
      </dl>
      <div class={styles.content}>
        {/* 左欄。セクションは別階層へ、質問は右欄の該当箇所へ移動する。 */}
        <nav aria-labelledby="check-sheet-items">
          <h2 id="check-sheet-items">チェック項目</h2>
          <ul class={styles.items}>
            {/* シート直下では、上の階層に戻るリンクを表示しない。 */}
            {parentId && <li><a href={upPath} aria-label="上の階層に戻る">..</a></li>}
            {items.map((item) => (
              <li key={item.id}>
                {item.type === 'SECTION' ? (
                  <a href={`${runPath}/${item.id}`}>{item.label}</a>
                ) : (
                  <a href={`#question-${item.id}`} aria-label={`質問 ${item.label}`}>
                    <span aria-hidden="true">? </span>{item.label}
                  </a>
                )}
              </li>
            ))}
          </ul>
        </nav>
        {/* 右欄。現在の階層にある質問と回答欄を表示する。 */}
        <section>
          <h2>質問</h2>
          {questions.length > 0 && (
            <form method="post">
              <ul class={styles.questions}>
                {questions.map((question: CheckSheetViewItem): JSX.Element => {
                  const answerName: string = `answer-${question.id}`

                  return (
                    <li key={question.id} id={`question-${question.id}`}>
                      {question.answerType === 'SINGLE_CHOICE' ? (
                        <fieldset data-answer-options="">
                          {/* 単一選択。質問ごとに同じ name を使い、選択を一つに絞る。 */}
                          <legend>{question.label}</legend>
                          <div class={styles.choices}>
                            {question.options.map((option) => (
                              <div key={option.id}>
                                <label class={styles.option}>
                                  <input type="radio" name={answerName} value={option.id} required={question.required} />
                                  {option.label}
                                </label>
                                {/* 補足のラベルと必須属性は、選択肢の設定から決める。 */}
                                {option.commentMode !== 'NONE' && (
                                  <label data-answer-comment={option.id} hidden>
                                    補足<span>{option.commentMode === 'REQUIRED' ? '（必須）' : '（任意）'}</span>
                                    <textarea name={`comment-${question.id}`} rows={3}
                                      required={option.commentMode === 'REQUIRED'} disabled />
                                  </label>
                                )}
                              </div>
                            ))}
                          </div>
                        </fieldset>
                      ) : (
                        <label>
                          {/* 自由記述の回答欄 */}
                          {question.label}
                          <textarea name={answerName} rows={3} required={question.required} />
                        </label>
                      )}
                    </li>
                  )
                })}
              </ul>
            </form>
          )}
        </section>
      </div>
      {questions.some((item) => item.answerType === 'SINGLE_CHOICE') && (
        <Script src="src/views/checkSheet/index.client.ts" />
      )}
    </main>
  )
}
