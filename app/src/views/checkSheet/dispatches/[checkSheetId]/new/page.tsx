import type { JSX } from 'hono/jsx/jsx-runtime'
import { Script } from '@/views/components/Script'
import type { DispatchCreateViewProps, DispatchFormChoiceView, DispatchFormViewValues } from './types'

const emptyQuestion: DispatchFormViewValues['questions'][number] = {
  label: '', section: '', answerType: 'TEXT', required: 'true', choices: '', optionalChoices: '', requiredChoices: '',
}
const emptyStage: DispatchFormViewValues['stages'][number] = { name: '', memberIds: [], roleId: '' }

function UserOptions({ users, selected }: { users: DispatchFormChoiceView[]; selected: string[] }): JSX.Element[] {
  return users.map(({ id, name }) => <option value={id} selected={selected.includes(id)}>{name}</option>)
}

function QuestionFields({ value }: { value: DispatchFormViewValues['questions'][number] }): JSX.Element {
  return (
    <fieldset data-dispatch-row>
      <legend>設問</legend>
      <p><label>セクション <input name="questionSection" value={value.section} maxlength={255} placeholder="店内確認 / 客席" /></label></p>
      <p><label>質問 <input name="questionLabel" value={value.label} required maxlength={1000} /></label></p>
      <p><label>回答形式 <select name="questionType" data-question-type>
        <option value="TEXT" selected={value.answerType === 'TEXT'}>自由記述</option>
        <option value="SINGLE_CHOICE" selected={value.answerType === 'SINGLE_CHOICE'}>単一選択</option>
      </select></label></p>
      <p><label>回答の要否 <select name="questionRequired">
        <option value="true" selected={value.required === 'true'}>必須</option>
        <option value="false" selected={value.required === 'false'}>任意</option>
      </select></label></p>
      <div data-question-options>
        <p>選択肢は1行に1件入力してください。</p>
        <p><label>補足なし <textarea name="choices" rows={2} maxlength={4000}>{'\n'}{value.choices}</textarea></label></p>
        <p><label>補足が任意 <textarea name="optionalChoices" rows={2} maxlength={4000}>{'\n'}{value.optionalChoices}</textarea></label></p>
        <p><label>補足が必須 <textarea name="requiredChoices" rows={2} maxlength={4000}>{'\n'}{value.requiredChoices}</textarea></label></p>
      </div>
      <button type="button" data-remove-row>設問を削除</button>
    </fieldset>
  )
}

function StageFields({ value, index, users, roles }: {
  value: DispatchFormViewValues['stages'][number]; index: number
  users: DispatchFormChoiceView[]; roles: DispatchFormChoiceView[]
}): JSX.Element {
  return (
    <fieldset data-dispatch-row>
      <legend>担当工程</legend>
      <p><label>工程名 <input name="stageName" value={value.name} required maxlength={255} /></label></p>
      <p><label>担当ユーザー <select multiple name={`stageMember-${index}`} data-stage-members>
        <UserOptions users={users} selected={value.memberIds} />
      </select></label></p>
      <p><label>対象組織内の担当役職 <select name="stageRole" data-stage-role>
        <option value="">ユーザーを直接指定</option>
        {roles.map(({ id, name }) => <option value={id} selected={id === value.roleId}>{name}</option>)}
      </select></label></p>
      <button type="button" data-remove-row>工程を削除</button>
    </fieldset>
  )
}

export function DispatchCreateView({ checkSheetId, sheetName, users, organizations, roles, values, error }: DispatchCreateViewProps): JSX.Element {
  return (
    <main>
      <p><a href={`/checkSheet/runs/${checkSheetId}`}>配布一覧に戻る</a></p>
      <h1>{sheetName}の配布を作成</h1>
      {error && <p role="alert">{error}</p>}
      <form method="post" action={`/checkSheet/dispatches/${checkSheetId}`} data-dispatch-form>
        <p><label>配布名 <input name="name" value={values?.name} required maxlength={255} /></label></p>
        <p><label>締切（日本時間・任意） <input type="datetime-local" name="dueAt" value={values?.dueAt} /></label></p>
        <fieldset>
          <legend>配布先</legend>
          <p><label>ユーザー <select name="userIds" multiple><UserOptions users={users} selected={values?.userIds ?? []} /></select></label></p>
          <p><label>組織 <select name="organizationIds" multiple>
            {organizations.map(({ id, name }) =>
              <option value={id} selected={values?.organizationIds.includes(id)}>{name}</option>)}
          </select></label></p>
        </fieldset>
        <section>
          <h2>設問</h2>
          <p>階層を作るときはセクション名を「/」で区切ります。</p>
          <div data-dispatch-rows="question">
            {(values?.questions.length ? values.questions : [emptyQuestion]).map((value) => <QuestionFields value={value} />)}
          </div>
          <template data-dispatch-template="question"><QuestionFields value={emptyQuestion} /></template>
          <p><button type="button" data-add-row="question">設問を追加</button></p>
        </section>
        <section>
          <h2>担当工程</h2>
          <p>上から順に実行します。組織宛ての配布では、役職で担当者を指定できます。</p>
          <div data-dispatch-rows="stage">
            {(values?.stages.length ? values.stages : [emptyStage]).map((value, index) =>
              <StageFields value={value} index={index} users={users} roles={roles} />)}
          </div>
          <template data-dispatch-template="stage"><StageFields value={emptyStage} index={0} users={users} roles={roles} /></template>
          <p><button type="button" data-add-row="stage">工程を追加</button></p>
        </section>
        <p><button type="submit">配布を開始</button></p>
      </form>
      <Script src="src/views/checkSheet/dispatches/[checkSheetId]/new/page.client.ts" />
    </main>
  )
}
