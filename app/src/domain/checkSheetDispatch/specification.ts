import type { DispatchDefinition, DispatchNode, DispatchStage, DispatchTarget } from './types'

/** 配置先が先にあるセクションか確認し、質問を持たない階層を弾く。 */
function getTreeError(nodes: DispatchNode[]): string | null {
  const nodeKeys: Set<string> = new Set()
  const sectionsWithoutChildren: Set<string> = new Set()
  const sectionKeys: Set<string> = new Set()

  for (const node of nodes) {
    if (nodeKeys.has(node.key) || (node.parentKey !== null && !sectionKeys.has(node.parentKey))) {
      // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
      return 'セクションと質問の並びを確認してください。'
    }
    nodeKeys.add(node.key)
    if (node.parentKey !== null) {
      sectionsWithoutChildren.delete(node.parentKey)
    }

    if (node.type === 'SECTION') {
      sectionKeys.add(node.key)
      sectionsWithoutChildren.add(node.key)
    } else if (node.answerType === 'SINGLE_CHOICE' && node.options.length < 2) {
      // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
      return '単一選択の設問には選択肢を2つ以上入力してください。'
    }
  }

  if (!nodes.some(({ type }) => type === 'QUESTION')) {
    // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
    return '質問を1つ以上追加してください。'
  }
  if (sectionsWithoutChildren.size > 0) {
    // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
    return '空のセクションに質問を追加してください。'
  }
  return null
}

/** 選択した最初の工程の担当先ごとに実行の配布先を決める。 */
export function getDispatchTargets(stages: DispatchStage[]): DispatchTarget[] {
  const assignee = stages[0]?.assignee
  switch (assignee?.type) {
    case 'USER':
      return assignee.userIds.map((id) => ({ type: 'USER', id }))
    case 'ORGANIZATION':
      return assignee.organizationIds.map((id) => ({ type: 'ORGANIZATION', id }))
    default:
      return []
  }
}

/** 指定された組織またはその配下に属するユーザーの役職をまとめる。 */
export function getAvailableRoleIds(
  rolesByOrganization: ReadonlyMap<string, readonly string[]>,
  organizationIds: readonly string[],
): Set<string> {
  return new Set(organizationIds.flatMap((id) => rolesByOrganization.get(id) ?? []))
}

/** 公開前に、配布期間、設問の親子関係、配布先と担当工程の組み合わせを確認する。 */
export function getDispatchCreationError(definition: DispatchDefinition, now: Date): string | null {
  if (definition.dueAt !== null && definition.dueAt <= now) {
    // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
    return '締切は現在より後の日時を指定してください。'
  }

  if (
    definition.startsAt !== null &&
    definition.dueAt !== null &&
    definition.dueAt <= definition.startsAt
  ) {
    // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
    return '締切は開始より後の日時を指定してください。'
  }

  const treeError: string | null = getTreeError(definition.nodes)
  if (treeError !== null) {
    return treeError
  }

  const [firstStage, ...laterStages] = definition.stages
  if (!firstStage || firstStage.assignee.type === 'TARGET_ORG_ROLE') {
    // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
    return '最初の工程では個人か組織を指定してください。'
  }
  if (
    firstStage.assignee.type === 'USER' &&
    laterStages.some(({ assignee }) => assignee.type === 'TARGET_ORG_ROLE')
  ) {
    // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
    return '配布先と同じ組織の役職は、最初の工程が組織の場合に指定できます。'
  }
  return null
}
