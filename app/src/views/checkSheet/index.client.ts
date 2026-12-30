/** 選んだ選択肢の補足欄だけを表示し、入力できるようにする。 */
for (const group of document.querySelectorAll<HTMLFieldSetElement>('[data-answer-options]')) {
  const comments: NodeListOf<HTMLLabelElement> = group.querySelectorAll('[data-answer-comment]')

  const syncComments = (): void => {
    const selectedId: string | undefined = group.querySelector<HTMLInputElement>('input[type="radio"]:checked')?.value

    for (const comment of comments) {
      const field: HTMLTextAreaElement | null = comment.querySelector('textarea')
      if (!field) {
        continue
      }

      const selected: boolean = selectedId === comment.dataset.answerComment
      comment.hidden = !selected
      field.disabled = !selected
    }
  }

  group.addEventListener('change', syncComments)
  syncComments()
}
