import type { JSX } from 'hono/jsx/jsx-runtime'
import { getAvailableRoleIds } from '@/domain/checkSheetDispatch/specification'
import { dispatchNameMaxLength } from '@/validation/checkSheetLimits'
import { Script } from '@/views/components/Script'
import { AddNodeButtons, NodeFields } from './nodeFields'
// biome-ignore lint/correctness/noUnresolvedImports: CSS Modulesの既定エクスポートはViteが生成する。
import styles from './page.module.css'
import { StageFields } from './stageFields'
import type { DispatchCreateViewProps, DispatchNodeView, DispatchStageView } from './types'

const nodeKeyPattern = /^node-[0-9]+$/u

const emptyQuestion: DispatchNodeView = {
  key: '',
  parentKey: '',
  type: 'QUESTION',
  label: '',
  answerType: 'TEXT',
  choices: '',
  optionalChoices: '',
  requiredChoices: '',
}
const emptySection: DispatchNodeView = { ...emptyQuestion, type: 'SECTION' }
const emptyStage: DispatchStageView = {
  name: '',
  type: 'USER',
  userIds: [],
  organizationIds: [],
  roleId: '',
}

/** 入力済み項目を親セクションごとに並べ、フォームを再表示できるようにする。 */
function groupNodes(nodes: DispatchNodeView[]): Map<string, DispatchNodeView[]> {
  const childrenByParent: Map<string, DispatchNodeView[]> = new Map()
  const sectionKeys: Set<string> = new Set()
  const seenKeys: Set<string> = new Set()
  for (const node of nodes) {
    if (nodeKeyPattern.test(node.key) && !seenKeys.has(node.key)) {
      seenKeys.add(node.key)
      const parentKey: string = sectionKeys.has(node.parentKey) ? node.parentKey : ''
      const children: DispatchNodeView[] = childrenByParent.get(parentKey) ?? []
      children.push({ ...node, parentKey })
      childrenByParent.set(parentKey, children)
      if (node.type === 'SECTION') {
        sectionKeys.add(node.key)
      }
    }
  }
  return childrenByParent
}

/** 配布期間、設問の階層、配布先を兼ねる担当工程を編集する画面。 */
export function DispatchCreateView({
  checkSheetId,
  sheetName,
  users,
  organizations,
  roles,
  values,
  error,
}: DispatchCreateViewProps): JSX.Element {
  const childrenByParent = groupNodes(values?.nodes ?? [])
  const organizationsByParent = Map.groupBy(organizations, ({ parentId }) => parentId)
  const rolesByOrganization: Map<string, string[]> = new Map(
    organizations.map(({ id, roleIds }) => [id, roleIds]),
  )
  const stageValues: DispatchStageView[] = values?.stages.length ? values.stages : [emptyStage]
  const allowTargetRole: boolean = stageValues[0]?.type === 'ORGANIZATION'
  const targetRoleIds: Set<string> = getAvailableRoleIds(
    rolesByOrganization,
    allowTargetRole ? (stageValues[0]?.organizationIds ?? []) : [],
  )

  return (
    <main>
      <p>
        <a href={`/checkSheet/runs/${checkSheetId}`}>配布一覧に戻る</a>
      </p>
      <h1>{sheetName}の配布を作成</h1>
      {Boolean(error) && <p role="alert">{error}</p>}
      <form method="post" action={`/checkSheet/dispatches/${checkSheetId}`} data-dispatch-form="">
        <p>
          <label>
            配布名{' '}
            <input
              name="name"
              value={values?.name}
              required={true}
              maxlength={dispatchNameMaxLength}
            />
          </label>
        </p>
        <p>
          <label>
            開始日時（日本時間・未指定ならすぐに開始）{' '}
            <input type="datetime-local" name="startsAt" value={values?.startsAt} />
          </label>
        </p>
        <p>
          <label>
            締切（日本時間・任意）{' '}
            <input type="datetime-local" name="dueAt" value={values?.dueAt} />
          </label>
        </p>
        <section>
          <h2>設問</h2>
          <p>セクションの中にもセクションや質問を追加できます。全設問への回答が必須です。</p>
          <div class={styles.nodeChildren} data-node-children="">
            {(childrenByParent.get('') ?? []).map((node) => (
              <NodeFields key={node.key} node={node} childrenByParent={childrenByParent} />
            ))}
          </div>
          <AddNodeButtons />
          <template data-node-template="SECTION">
            <NodeFields node={emptySection} childrenByParent={new Map()} />
          </template>
          <template data-node-template="QUESTION">
            <NodeFields node={emptyQuestion} childrenByParent={new Map()} />
          </template>
        </section>
        <section>
          <h2>担当工程</h2>
          <p>上から順に進みます。最初の工程で選んだ個人・組織ごとに実行を1件作成します。</p>
          <div class={styles.stageRows} data-stage-rows="">
            {stageValues.map((value, index) => (
              <StageFields
                value={value}
                index={index}
                users={users}
                roles={roles}
                rolesByOrganization={rolesByOrganization}
                targetRoleIds={targetRoleIds}
                organizationsByParent={organizationsByParent}
                allowTargetRole={allowTargetRole}
              />
            ))}
          </div>
          <template data-stage-template="">
            <StageFields
              value={emptyStage}
              index="template"
              users={users}
              roles={roles}
              rolesByOrganization={rolesByOrganization}
              targetRoleIds={targetRoleIds}
              organizationsByParent={organizationsByParent}
              allowTargetRole={true}
            />
          </template>
          <template data-role-options="">
            {roles.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </template>
          <p>
            <button type="button" data-add-stage="">
              工程を追加
            </button>
          </p>
        </section>
        <p>
          <button type="submit">配布を登録</button>
        </p>
      </form>
      <Script src="src/views/checkSheet/dispatches/[checkSheetId]/new/page.client.ts" />
    </main>
  )
}
