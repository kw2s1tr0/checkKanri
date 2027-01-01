const form: HTMLFormElement | null = document.querySelector('[data-dispatch-form]')
const stageRows: HTMLElement | null | undefined = form?.querySelector('[data-stage-rows]')
const nodeKeys: Set<string> = new Set(
  Array.from(
    form?.querySelectorAll<HTMLInputElement>('[data-node-key]') ?? [],
    ({ value }) => value,
  ),
)
let nextNodeNumber: number = nodeKeys.size

/** 既存の入力や再表示された質問と重ならないキーを発行する。 */
function nextNodeKey(): string {
  let key: string
  do {
    nextNodeNumber += 1
    key = `node-${nextNodeNumber}`
  } while (nodeKeys.has(key))
  nodeKeys.add(key)
  return key
}

/** 質問の回答形式に合わせて選択肢の欄を表示する。 */
function updateQuestion(row: HTMLElement): void {
  const answerType: HTMLSelectElement | null = row.querySelector('[data-question-type]')
  const options: HTMLElement | null = row.querySelector('[data-question-options]')
  if (answerType && options) {
    options.hidden = answerType.value !== 'SINGLE_CHOICE'
  }
}

/** 子項目の追加先を特定し、入力名を新しいキーにそろえて行を追加する。 */
function addNode(button: HTMLButtonElement, type: string): void {
  const parent: HTMLElement | null = button.closest('[data-node-row]')
  const destination: HTMLElement | null | undefined = parent
    ? parent.querySelector(':scope > [data-node-children]')
    : form?.querySelector('[data-node-children]')
  const template: HTMLTemplateElement | null | undefined = form?.querySelector(
    `template[data-node-template="${type}"]`,
  )
  if (!(destination && template)) {
    return
  }

  const fragment = document.importNode(template.content, true)
  const keyInput: HTMLInputElement | null = fragment.querySelector('[data-node-key]')
  const parentInput: HTMLInputElement | null = fragment.querySelector('[data-node-parent]')
  if (!(keyInput && parentInput)) {
    return
  }

  const key: string = nextNodeKey()
  keyInput.value = key
  parentInput.value =
    parent?.querySelector<HTMLInputElement>(':scope > [data-node-key]')?.value ?? ''
  for (const field of fragment.querySelectorAll<
    HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
  >('[data-node-field]')) {
    field.name = `${field.dataset.nodeField}-${key}`
  }

  const label: HTMLInputElement | HTMLTextAreaElement | null = fragment.querySelector(
    '[data-node-field="nodeLabel"]',
  )
  destination.append(fragment)
  label?.focus()
}

const stageTypeSelector = '[data-stage-type]'
const roleOptions: HTMLOptionElement[] = Array.from(
  form
    ?.querySelector<HTMLTemplateElement>('[data-role-options]')
    ?.content.querySelectorAll('option') ?? [],
)

/** 選択した組織と配下の所属者が持つ役職をまとめる。 */
function getSelectedRoleIds(row?: HTMLElement): Set<string> {
  const checkedOrganizations = row?.querySelectorAll<HTMLInputElement>(
    '[data-organization-roles]:checked',
  )
  return new Set(
    Array.from(checkedOrganizations ?? []).flatMap(
      ({ dataset }) => dataset.organizationRoles?.split(' ').filter(Boolean) ?? [],
    ),
  )
}

/** 候補から外れた選択を解除し、選べる役職だけを選択欄に入れる。 */
function updateRoleOptions(select: HTMLSelectElement, roleIds: ReadonlySet<string>): void {
  const placeholder: HTMLOptionElement | undefined = select.options[0]
  if (!placeholder) {
    return
  }

  const currentRoleId: string = select.value
  const availableOptions = roleOptions.filter(({ value }) => roleIds.has(value))
  select.replaceChildren(placeholder, ...availableOptions.map((option) => option.cloneNode(true)))
  select.value = roleIds.has(currentRoleId) ? currentRoleId : ''
}

/** 最初の工程が組織の場合だけ、後続工程でその配布先の役職を選べるようにする。 */
function updateTargetRole(row: HTMLElement, available: boolean): void {
  const targetRole: HTMLInputElement | null = row.querySelector(
    `${stageTypeSelector}[value="TARGET_ORG_ROLE"]`,
  )
  if (!targetRole) {
    return
  }

  targetRole.disabled = !available
  const label: HTMLLabelElement | null = targetRole.closest('label')
  if (label) {
    label.hidden = !available
  }
  if (!available && targetRole.checked) {
    const individual: HTMLInputElement | null = row.querySelector(
      `${stageTypeSelector}[value="USER"]`,
    )
    if (individual) {
      individual.checked = true
    }
  }
}

/** 工程の順番を入力名に反映し、選択中の担当欄だけを送信できるようにする。 */
function updateStageControls(
  row: HTMLElement,
  index: number,
  total: number,
  targetsOrganizations: boolean,
): void {
  for (const field of row.querySelectorAll<HTMLInputElement | HTMLSelectElement>(
    '[data-stage-field]',
  )) {
    field.name = `${field.dataset.stageField}-${index}`
  }

  updateTargetRole(row, index > 0 && targetsOrganizations)
  const selectedType: string | undefined = row.querySelector<HTMLInputElement>(
    `${stageTypeSelector}:checked`,
  )?.value
  for (const panel of row.querySelectorAll<HTMLFieldSetElement>('[data-stage-panel]')) {
    const active: boolean = panel.dataset.stagePanel === selectedType
    panel.hidden = !active
    panel.disabled = !active
  }

  const legend: HTMLLegendElement | null = row.querySelector(':scope > legend')
  if (legend) {
    // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
    legend.textContent = index === 0 ? '最初の工程（配布先）' : '担当工程'
  }
  const remove: HTMLButtonElement | null = row.querySelector('[data-remove-stage]')
  if (remove) {
    remove.disabled = total === 1
  }
}

/** 現在の順番と、最初の工程で選んだ配布先の種類を全工程に反映する。 */
function updateStages(): void {
  const rows: HTMLElement[] = Array.from(
    stageRows?.querySelectorAll<HTMLElement>('[data-stage-row]') ?? [],
  )
  const firstType: string | undefined = rows[0]?.querySelector<HTMLInputElement>(
    `${stageTypeSelector}:checked`,
  )?.value
  const targetRoleIds: Set<string> = getSelectedRoleIds(
    firstType === 'ORGANIZATION' ? rows[0] : undefined,
  )
  for (const [index, row] of rows.entries()) {
    updateStageControls(row, index, rows.length, firstType === 'ORGANIZATION')
    const organizationRoleIds: Set<string> = getSelectedRoleIds(row)
    for (const select of row.querySelectorAll<HTMLSelectElement>('[data-role-scope]')) {
      updateRoleOptions(
        select,
        select.dataset.roleScope === 'target' ? targetRoleIds : organizationRoleIds,
      )
    }
  }
}

/** 工程を追加してから入力名と担当方式の表示を更新する。 */
function addStage(): void {
  const template: HTMLTemplateElement | null | undefined =
    form?.querySelector('[data-stage-template]')
  if (!(template && stageRows)) {
    return
  }
  const fragment = document.importNode(template.content, true)
  const name: HTMLInputElement | null = fragment.querySelector('[data-stage-name]')
  stageRows.append(fragment)
  updateStages()
  name?.focus()
}

form?.addEventListener('change', ({ target }) => {
  if (target instanceof HTMLSelectElement && target.hasAttribute('data-question-type')) {
    const row: HTMLElement | null = target.closest('[data-node-row]')
    if (row) {
      updateQuestion(row)
    }
  }
  if (
    target instanceof HTMLInputElement &&
    (target.dataset.stageField === 'stageType' || target.hasAttribute('data-organization-roles'))
  ) {
    updateStages()
  }
})

form?.addEventListener('click', ({ target }) => {
  if (!(target instanceof HTMLButtonElement)) {
    return
  }
  if (target.dataset.addNode) {
    addNode(target, target.dataset.addNode)
  } else if (target.hasAttribute('data-remove-node')) {
    target.closest('[data-node-row]')?.remove()
  } else if (target.hasAttribute('data-add-stage')) {
    addStage()
  } else if (target.hasAttribute('data-remove-stage')) {
    target.closest('[data-stage-row]')?.remove()
    updateStages()
  }
})

updateStages()
