const form: HTMLFormElement | null = document.querySelector('[data-dispatch-form]')

/** 行追加・削除後の入力名と、回答形式・担当指定に応じた表示を揃える。 */
function updateRows(): void {
  if (!form) {
    return
  }

  // 削除後も、担当者の入力名を工程の表示順と一致させる。
  const memberSelects = form.querySelectorAll<HTMLSelectElement>(
    '[data-dispatch-rows="stage"] [data-stage-members]',
  )
  for (const [index, select] of memberSelects.entries()) {
    select.name = `stageMember-${index}`
    const role: HTMLSelectElement | null | undefined = select
      .closest('[data-dispatch-row]')
      ?.querySelector('[data-stage-role]')
    select.disabled = Boolean(role?.value)
  }

  const rows = form.querySelectorAll<HTMLElement>('[data-dispatch-rows] [data-dispatch-row]')
  for (const row of rows) {
    const type: HTMLSelectElement | null = row.querySelector('[data-question-type]')
    const options: HTMLElement | null = row.querySelector('[data-question-options]')
    if (type && options) {
      options.hidden = type.value === 'TEXT'
    }
    const remove: HTMLButtonElement | null = row.querySelector('[data-remove-row]')
    if (remove) {
      remove.disabled = row.parentElement?.childElementCount === 1
    }
  }
}

form?.addEventListener('change', updateRows)
form?.addEventListener('click', (event) => {
  if (!(event.target instanceof HTMLButtonElement)) {
    return
  }
  const type: string | undefined = event.target.dataset.addRow
  if (type === 'question' || type === 'stage') {
    const template: HTMLTemplateElement | null = form.querySelector(
      `[data-dispatch-template="${type}"]`,
    )
    const rows: HTMLElement | null = form.querySelector(`[data-dispatch-rows="${type}"]`)
    if (template && rows) {
      rows.append(template.content.cloneNode(true))
      rows.lastElementChild?.querySelector('input')?.focus()
    }
  } else if (event.target.hasAttribute('data-remove-row')) {
    event.target.closest('[data-dispatch-row]')?.remove()
  }
  updateRows()
})
updateRows()
