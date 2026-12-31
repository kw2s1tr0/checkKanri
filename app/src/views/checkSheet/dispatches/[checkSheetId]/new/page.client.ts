const form: HTMLFormElement | null = document.querySelector('[data-dispatch-form]')

function updateRows(): void {
  form?.querySelectorAll<HTMLSelectElement>('[data-dispatch-rows="stage"] [data-stage-members]')
    .forEach((select, index) => {
      select.name = `stageMember-${index}`
      const role: HTMLSelectElement | null | undefined = select.closest('[data-dispatch-row]')?.querySelector('[data-stage-role]')
      select.disabled = Boolean(role?.value)
    })

  form?.querySelectorAll<HTMLElement>('[data-dispatch-rows] [data-dispatch-row]').forEach((row) => {
    const type: HTMLSelectElement | null = row.querySelector('[data-question-type]')
    const options: HTMLElement | null = row.querySelector('[data-question-options]')
    if (type && options) {
      options.hidden = type.value === 'TEXT'
    }
    const remove: HTMLButtonElement | null = row.querySelector('[data-remove-row]')
    if (remove) {
      remove.disabled = row.parentElement?.childElementCount === 1
    }
  })
}

form?.addEventListener('change', updateRows)
form?.addEventListener('click', (event) => {
  if (!(event.target instanceof HTMLButtonElement)) {
    return
  }
  const type: string | undefined = event.target.dataset.addRow
  if (type === 'question' || type === 'stage') {
    const template: HTMLTemplateElement | null = form.querySelector(`[data-dispatch-template="${type}"]`)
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
