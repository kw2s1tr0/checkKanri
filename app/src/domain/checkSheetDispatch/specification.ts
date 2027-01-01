export type DispatchOption = {
  label: string
  commentMode: 'NONE' | 'OPTIONAL' | 'REQUIRED'
}

export type DispatchQuestion = {
  label: string
  sections: string[]
  answerType: 'TEXT' | 'SINGLE_CHOICE'
  required: boolean
  options: DispatchOption[]
}

export type DispatchStage = {
  name: string
  memberIds: string[]
  roleId: string | null
}

export type DispatchTarget = { type: 'USER' | 'ORGANIZATION'; id: string }

export type DispatchDefinition = {
  name: string
  dueAt: Date | null
  questions: DispatchQuestion[]
  stages: DispatchStage[]
  targets: DispatchTarget[]
}

/** 公開前に、配布の構成がすべての実行で成立するか判定する。 */
export function getDispatchCreationError(definition: DispatchDefinition, now: Date): string | null {
  if (definition.dueAt !== null && definition.dueAt <= now) {
    // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
    return '締切は現在より後の日時を指定してください。'
  }

  for (const question of definition.questions) {
    if (question.answerType === 'SINGLE_CHOICE' && question.options.length < 2) {
      // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
      return '単一選択の設問には選択肢を2つ以上入力してください。'
    }
  }

  for (const stage of definition.stages) {
    if (stage.roleId === null && stage.memberIds.length === 0) {
      // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
      return '各工程に担当ユーザーまたは役職を指定してください。'
    }
    if (stage.roleId !== null && definition.targets.some((target) => target.type === 'USER')) {
      // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
      return '役職で担当者を決める工程は、組織宛ての配布で使えます。'
    }
  }

  return null
}
