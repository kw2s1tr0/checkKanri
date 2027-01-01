import type { JSX } from 'hono/jsx/jsx-runtime'
import { answerTextMaxLength } from '@/validation/checkSheetLimits'
import { Script } from '@/views/components/Script'
// biome-ignore lint/correctness/noUnresolvedImports: CSS Modulesの既定エクスポートはViteが生成する。
import styles from './page.module.css'
import type { AnswerOptionViewProps, CheckSheetRunViewProps, CheckSheetViewItem } from './types'

const dispatchDateTime = new Intl.DateTimeFormat('ja-JP', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Tokyo',
})

/** 単一選択の選択肢を表示し、選択中の補足欄だけを入力できるようにする。 */
function AnswerOptionView({
  option,
  answerName,
  commentName,
  selected,
  comment,
}: AnswerOptionViewProps): JSX.Element {
  return (
    <div>
      <label class={styles.option}>
        <input
          type="radio"
          name={answerName}
          value={option.id}
          checked={selected}
          required={true}
        />
        {option.label}
      </label>
      {/* 補足は記録済みの選択肢の欄にだけ入れる。 */}
      {option.commentMode !== 'NONE' && (
        <label data-answer-comment={option.id} hidden={!selected}>
          補足
          <span>{option.commentMode === 'REQUIRED' ? '（必須）' : '（任意）'}</span>
          <textarea
            name={commentName}
            rows={3}
            required={option.commentMode === 'REQUIRED'}
            disabled={!selected}
            maxlength={answerTextMaxLength}
          >
            {`\n${selected ? comment : ''}`}
          </textarea>
        </label>
      )}
    </div>
  )
}

/** シート情報と、現在の階層のチェック項目・回答欄を表示する。 */
export function CheckSheetRunView(props: CheckSheetRunViewProps): JSX.Element {
  const { checkSheetId, sheetName, dispatchName, startsAt, dueAt } = props
  return (
    <main class={styles.checkSheet} hx-history="false">
      <p>
        <a href={`/checkSheet/runs/${checkSheetId}`}>配布一覧に戻る</a>
      </p>
      {/* シート名と、今回の実行が使う配布の情報 */}
      <h1>{sheetName}</h1>
      <dl class={styles.details}>
        <dt>配布名</dt>
        <dd>{dispatchName}</dd>
        <dt>開始日時（日本時間）</dt>
        <dd>
          <time dateTime={startsAt.toISOString()}>{dispatchDateTime.format(startsAt)}</time>
        </dd>
        <dt>締切（日本時間）</dt>
        <dd>
          {dueAt ? (
            <time dateTime={dueAt.toISOString()}>{dispatchDateTime.format(dueAt)}</time>
          ) : (
            '設定なし'
          )}
        </dd>
      </dl>
      <CheckSheetContentView {...props} />
      {/* 差し替え後の設問でも工程切り替えと補足欄の表示を有効にする。 */}
      <Script src="src/views/checkSheet/[runId]/page.client.ts" />
    </main>
  )
}

/** 左右の欄をまとめて描画する。階層の移動ではこの部分を差し替える。 */
export function CheckSheetContentView({
  runId,
  parentId,
  upNodeId,
  stages,
  initialStageId,
  editableStageIds,
  items,
  answerError,
}: CheckSheetRunViewProps): JSX.Element {
  // HTMXの差し替え先と、ナビゲーションの見出しを参照するID。
  const contentId = 'check-sheet-content'
  const itemsHeadingId = 'check-sheet-items'

  const runPath = `/checkSheet/${runId}`
  const upPath = upNodeId ? `${runPath}/${upNodeId}` : runPath
  const questions: CheckSheetViewItem[] = items.filter((item) => item.type === 'QUESTION')

  return (
    <div id={contentId} class={styles.content}>
      {/* 左欄。セクションは別階層へ、質問は右欄の該当箇所へ移動する。 */}
      <nav aria-labelledby={itemsHeadingId}>
        <h2 id={itemsHeadingId}>チェック項目</h2>
        <ul class={styles.items}>
          {/* シート直下では、上の階層に戻るリンクを表示しない。 */}
          {Boolean(parentId) && (
            <li>
              <a
                href={upPath}
                hx-boost="true"
                hx-target={`#${contentId}`}
                hx-swap="outerHTML"
                aria-label="上の階層に戻る"
              >
                ..
              </a>
            </li>
          )}
          {items.map((item) => (
            <li key={item.id}>
              {item.type === 'SECTION' ? (
                <a
                  href={`${runPath}/${item.id}`}
                  hx-boost="true"
                  hx-target={`#${contentId}`}
                  hx-swap="outerHTML"
                >
                  {item.label}
                </a>
              ) : (
                <a href={`#question-${item.id}`} aria-label={`質問 ${item.label}`}>
                  <span aria-hidden="true">? </span>
                  {item.label}
                </a>
              )}
            </li>
          ))}
        </ul>
      </nav>
      {/* 右欄。現在の階層にある質問と回答欄を表示する。 */}
      <section>
        <h2>質問</h2>
        {stages
          .filter(({ id }) => editableStageIds.includes(id))
          .map(({ id, name }) => (
            <form method="post" action={`/checkSheet/answers/${runId}/stages/${id}/complete`}>
              <p>
                <button type="submit">{name}を完了</button>
              </p>
            </form>
          ))}
        {questions.length > 0 && (
          <ul class={styles.questions}>
            {questions.map((question) => (
              <li key={question.id} id={`question-${question.id}`}>
                <h3 class={styles.questionTitle}>{question.label}</h3>
                {answerError?.questionId === question.id && (
                  <p role="alert">{answerError.message}</p>
                )}
                <form
                  method="post"
                  action={`/checkSheet/answers/${runId}/questions/${question.id}`}
                >
                  {Boolean(parentId) && <input type="hidden" name="parentId" value={parentId} />}
                  {/* この設問で表示する工程を選ぶ。 */}
                  {stages.length > 0 && (
                    <label>
                      工程{' '}
                      <select data-stage-select="">
                        {stages.map((stage) => (
                          <option
                            key={stage.id}
                            value={stage.id}
                            selected={stage.id === initialStageId}
                          >
                            {stage.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {/* 工程ごとに独立した入力欄を置き、記録済みの回答を初期値にする。 */}
                  {question.stages.map((stage): JSX.Element => {
                    // 設問と工程の ID を名前に含め、ラジオボタンを工程ごとにグループ化する。
                    const answerName: string = `answer-${question.id}-${stage.id}`
                    const commentName: string = `comment-${question.id}-${stage.id}`
                    const singleChoice: boolean = question.answerType === 'SINGLE_CHOICE'
                    const visible: boolean = stage.id === initialStageId
                    const editable: boolean = editableStageIds.includes(stage.id)
                    const draft =
                      answerError?.questionId === question.id && answerError.stageId === stage.id
                        ? answerError.form
                        : undefined

                    return (
                      <fieldset
                        key={stage.id}
                        data-stage-id={stage.id}
                        data-editable-stage={editable ? '' : undefined}
                        hidden={!visible}
                        disabled={!(visible && editable)}
                        aria-label={`${question.label} ${stage.name}の回答`}
                      >
                        {/* 回答形式に合わせて、選択肢または自由記述の入力欄を表示する。 */}
                        {singleChoice ? (
                          <div class={styles.choices} data-answer-options="">
                            {question.options.map((option) => (
                              <AnswerOptionView
                                key={option.id}
                                option={option}
                                answerName={answerName}
                                commentName={commentName}
                                selected={(draft?.answer ?? stage.selectedOptionId) === option.id}
                                comment={draft?.comment ?? stage.text ?? ''}
                              />
                            ))}
                          </div>
                        ) : (
                          <textarea
                            name={answerName}
                            rows={3}
                            required={true}
                            maxlength={answerTextMaxLength}
                            aria-label={`${question.label} ${stage.name}の回答`}
                          >
                            {`\n${draft?.answer ?? stage.text ?? ''}`}
                          </textarea>
                        )}
                        {editable && (
                          <p>
                            <button type="submit" name="stageId" value={stage.id}>
                              回答を保存
                            </button>
                          </p>
                        )}
                      </fieldset>
                    )
                  })}
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
