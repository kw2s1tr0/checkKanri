export type AnswerContent = { selectedOptionId: string | null; text: string | null }

export type AnswerQuestion = {
  answerType: 'TEXT' | 'SINGLE_CHOICE'
  required: boolean
  options: { id: string; commentMode: 'NONE' | 'OPTIONAL' | 'REQUIRED' }[]
}

/** 構成済みの設問に対して回答形式、必須回答、補足欄を検証する。 */
export function getAnswerError(question: AnswerQuestion, answer: AnswerContent): string | null {
  if (question.answerType === 'TEXT') {
    if (answer.selectedOptionId !== null) {
      return 'この設問は自由記述で回答してください。'
    }
    return question.required && !answer.text ? '回答を入力してください。' : null
  }

  if (answer.selectedOptionId === null) {
    return question.required || answer.text ? '選択肢を選んでください。' : null
  }

  const option = question.options.find(({ id }) => id === answer.selectedOptionId)
  if (!option) {
    return 'この設問の選択肢を選んでください。'
  }
  if (option.commentMode === 'REQUIRED' && !answer.text) {
    return '補足を入力してください。'
  }
  if (option.commentMode === 'NONE' && answer.text) {
    return 'この選択肢では補足を入力できません。'
  }
  return null
}
