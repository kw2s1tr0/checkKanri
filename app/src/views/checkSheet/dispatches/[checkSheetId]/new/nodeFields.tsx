import type { JSX } from 'hono/jsx/jsx-runtime'
import {
  choiceListMaxLength,
  questionLabelMaxLength,
  sectionLabelMaxLength,
} from '@/validation/checkSheetLimits'
// biome-ignore lint/correctness/noUnresolvedImports: CSS Modulesの既定エクスポートはViteが生成する。
import styles from './page.module.css'
import type { DispatchNodeView } from './types'

/** 質問本文と、単一選択にした場合に使う選択肢を描画する。 */
function QuestionFields({ node }: { node: DispatchNodeView }): JSX.Element {
  return (
    <>
      <p>
        <label>
          質問
          <textarea
            class={styles.questionText}
            name={`nodeLabel-${node.key}`}
            data-node-field="nodeLabel"
            rows={3}
            required={true}
            maxlength={questionLabelMaxLength}
          >
            {`\n${node.label}`}
          </textarea>
        </label>
      </p>
      <p>
        <label>
          回答形式{' '}
          <select
            name={`nodeAnswerType-${node.key}`}
            data-node-field="nodeAnswerType"
            data-question-type=""
          >
            <option value="TEXT" selected={node.answerType === 'TEXT'}>
              自由記述
            </option>
            <option value="SINGLE_CHOICE" selected={node.answerType === 'SINGLE_CHOICE'}>
              単一選択
            </option>
          </select>
        </label>
      </p>
      <div data-question-options="" hidden={node.answerType !== 'SINGLE_CHOICE'}>
        <p>選択肢は1行に1件入力してください。</p>
        <p>
          <label>
            補足なし{' '}
            <textarea
              name={`nodeChoices-${node.key}`}
              data-node-field="nodeChoices"
              rows={2}
              maxlength={choiceListMaxLength}
            >
              {`\n${node.choices}`}
            </textarea>
          </label>
        </p>
        <p>
          <label>
            補足が任意{' '}
            <textarea
              name={`nodeOptionalChoices-${node.key}`}
              data-node-field="nodeOptionalChoices"
              rows={2}
              maxlength={choiceListMaxLength}
            >
              {`\n${node.optionalChoices}`}
            </textarea>
          </label>
        </p>
        <p>
          <label>
            補足が必須{' '}
            <textarea
              name={`nodeRequiredChoices-${node.key}`}
              data-node-field="nodeRequiredChoices"
              rows={2}
              maxlength={choiceListMaxLength}
            >
              {`\n${node.requiredChoices}`}
            </textarea>
          </label>
        </p>
      </div>
    </>
  )
}

/** 今いる階層にセクションか質問を追加する。 */
export function AddNodeButtons(): JSX.Element {
  return (
    <p>
      <button type="button" data-add-node="SECTION">
        セクションを追加
      </button>{' '}
      <button type="button" data-add-node="QUESTION">
        質問を追加
      </button>
    </p>
  )
}

/** 1つのセクションまたは質問を描画する。セクションの中には子項目を配置する。 */
export function NodeFields({
  node,
  childrenByParent,
}: {
  node: DispatchNodeView
  childrenByParent: ReadonlyMap<string, DispatchNodeView[]>
}): JSX.Element {
  const isSection: boolean = node.type === 'SECTION'
  return (
    <fieldset data-node-row="">
      <legend>{isSection ? 'セクション' : '質問'}</legend>
      <input type="hidden" name="nodeKey" value={node.key} data-node-key="" />
      <input
        type="hidden"
        name={`nodeType-${node.key}`}
        value={node.type}
        data-node-field="nodeType"
      />
      <input
        type="hidden"
        name={`nodeParent-${node.key}`}
        value={node.parentKey}
        data-node-field="nodeParent"
        data-node-parent=""
      />

      {isSection ? (
        <>
          <p>
            <label>
              セクション名{' '}
              <input
                name={`nodeLabel-${node.key}`}
                data-node-field="nodeLabel"
                value={node.label}
                required={true}
                maxlength={sectionLabelMaxLength}
              />
            </label>
          </p>
          <div class={styles.nodeChildren} data-node-children="">
            {(childrenByParent.get(node.key) ?? []).map((child) => (
              <NodeFields key={child.key} node={child} childrenByParent={childrenByParent} />
            ))}
          </div>
          <AddNodeButtons />
        </>
      ) : (
        <QuestionFields node={node} />
      )}

      <button type="button" data-remove-node="">
        {/* biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。 */}
        {isSection ? 'セクションを削除' : '質問を削除'}
      </button>
    </fieldset>
  )
}
