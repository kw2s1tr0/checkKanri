// 差し替え後も、工程セレクトを変えた設問の回答欄だけを切り替える。
document.addEventListener('change', (event: Event): void => {
  const stageSelect = event.target
  if (!(stageSelect instanceof HTMLSelectElement && stageSelect.matches('[data-stage-select]'))) {
    return
  }

  const stageFields = stageSelect
    .closest('li')
    ?.querySelectorAll<HTMLFieldSetElement>('[data-stage-id]')
  for (const fieldset of stageFields ?? []) {
    const visible: boolean = fieldset.dataset.stageId === stageSelect.value
    fieldset.hidden = !visible
    fieldset.disabled = !(visible && fieldset.hasAttribute('data-editable-stage'))
  }
})

// ラジオボタンを選んだとき、その選択肢の補足欄だけを表示する。
document.addEventListener('change', (event: Event): void => {
  const option = event.target
  if (!(option instanceof HTMLInputElement) || option.type !== 'radio') {
    return
  }

  const comments = option
    .closest('[data-answer-options]')
    ?.querySelectorAll<HTMLLabelElement>('[data-answer-comment]')
  for (const comment of comments ?? []) {
    const field: HTMLTextAreaElement | null = comment.querySelector('textarea')
    if (field) {
      const selected: boolean = option.value === comment.dataset.answerComment
      comment.hidden = !selected
      field.disabled = !selected
    }
  }
})
