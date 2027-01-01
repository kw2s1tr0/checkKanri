import type { JSX } from 'hono/jsx/jsx-runtime'
import { getAvailableRoleIds } from '@/domain/checkSheetDispatch/specification'
import { stageNameMaxLength } from '@/validation/checkSheetLimits'
// biome-ignore lint/correctness/noUnresolvedImports: CSS Modulesの既定エクスポートはViteが生成する。
import styles from './page.module.css'
import type {
  DispatchCreateViewProps,
  DispatchFormChoiceView,
  DispatchOrganizationView,
  DispatchStageView,
} from './types'

const assigneeTypes = [
  { value: 'USER', label: '個人' },
  { value: 'ORGANIZATION', label: '組織' },
  // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
  { value: 'TARGET_ORG_ROLE', label: '配布先と同じ組織の役職' },
] as const

/** 組織の親子関係に沿ってチェックボックスを入れ子にする。 */
function OrganizationChoices({
  organizationsByParent,
  parentId,
  name,
  selected,
}: {
  organizationsByParent: ReadonlyMap<string | null, DispatchOrganizationView[]>
  parentId: string | null
  name: string
  selected: string[]
}): JSX.Element | null {
  const organizations: DispatchOrganizationView[] | undefined = organizationsByParent.get(parentId)
  if (!organizations?.length) {
    return null
  }

  return (
    <ul class={styles.organizationTree}>
      {organizations.map((organization) => (
        <li key={organization.id}>
          <label>
            <input
              type="checkbox"
              name={name}
              value={organization.id}
              checked={selected.includes(organization.id)}
              data-stage-field="stageOrganization"
              data-organization-roles={organization.roleIds.join(' ')}
              aria-label={organization.path.join(' / ')}
            />
            {organization.name}（{organization.code}）
          </label>
          <OrganizationChoices
            organizationsByParent={organizationsByParent}
            parentId={organization.id}
            name={name}
            selected={selected}
          />
        </li>
      ))}
    </ul>
  )
}

/** 工程の担当役職を描画する。空欄を許す場合は所属者全員を対象とする。 */
function RoleSelect({
  roles,
  name,
  selected,
  required,
  roleIds,
}: {
  roles: DispatchFormChoiceView[]
  name: string
  selected: string
  required: boolean
  roleIds: ReadonlySet<string>
}): JSX.Element {
  return (
    <label>
      担当役職{' '}
      <select
        name={name}
        data-stage-field="stageRole"
        data-role-scope={required ? 'target' : 'organization'}
        required={required}
      >
        <option value="">
          {/* biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。 */}
          {required ? '役職を選択' : '所属者全員'}
        </option>
        {roles
          .filter(({ id }) => roleIds.has(id))
          .map(({ id, name: roleName }) => (
            <option key={id} value={id} selected={id === selected}>
              {roleName}
            </option>
          ))}
      </select>
    </label>
  )
}

/** 工程と担当方式を描画し、選択中の方式に対応する入力欄だけを有効にする。 */
export function StageFields({
  value,
  index,
  users,
  roles,
  rolesByOrganization,
  targetRoleIds,
  organizationsByParent,
  allowTargetRole,
}: {
  value: DispatchStageView
  index: number | 'template'
  users: DispatchCreateViewProps['users']
  roles: DispatchFormChoiceView[]
  rolesByOrganization: ReadonlyMap<string, readonly string[]>
  targetRoleIds: ReadonlySet<string>
  organizationsByParent: ReadonlyMap<string | null, DispatchOrganizationView[]>
  allowTargetRole: boolean
}): JSX.Element {
  const targetRoleAvailable: boolean = index !== 0 && allowTargetRole
  const type: string =
    value.type === 'TARGET_ORG_ROLE' && !targetRoleAvailable ? 'USER' : value.type
  return (
    <fieldset data-stage-row="">
      <legend>
        {/* biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。 */}
        {index === 0 ? '最初の工程（配布先）' : '担当工程'}
      </legend>
      <p>
        <label>
          工程名{' '}
          <input
            name="stageName"
            data-stage-name=""
            value={value.name}
            required={true}
            maxlength={stageNameMaxLength}
          />
        </label>
      </p>

      <fieldset>
        <legend>担当の指定方法</legend>
        <div class={styles.stageAssignees}>
          {assigneeTypes.map(({ value: mode, label }) => (
            <label key={mode} hidden={mode === 'TARGET_ORG_ROLE' && !targetRoleAvailable}>
              <input
                type="radio"
                name={`stageType-${index}`}
                value={mode}
                data-stage-field="stageType"
                data-stage-type=""
                checked={mode === type}
                disabled={mode === 'TARGET_ORG_ROLE' && !targetRoleAvailable}
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset data-stage-panel="USER" hidden={type !== 'USER'} disabled={type !== 'USER'}>
        <legend>担当する個人</legend>
        <ul class={styles.choices}>
          {users.map(({ id, name, employeeCode }) => (
            <li key={id}>
              <label>
                <input
                  type="checkbox"
                  name={`stageUser-${index}`}
                  value={id}
                  checked={value.userIds.includes(id)}
                  data-stage-field="stageUser"
                />
                {name}
                {employeeCode ? `（${employeeCode}）` : ''}
              </label>
            </li>
          ))}
        </ul>
      </fieldset>

      <fieldset
        data-stage-panel="ORGANIZATION"
        hidden={type !== 'ORGANIZATION'}
        disabled={type !== 'ORGANIZATION'}
      >
        <legend>担当する組織</legend>
        <p>上位組織の実行は、配下の所属者が共有します。</p>
        <div class={styles.choices}>
          <OrganizationChoices
            organizationsByParent={organizationsByParent}
            parentId={null}
            name={`stageOrganization-${index}`}
            selected={value.organizationIds}
          />
        </div>
        <p>
          <RoleSelect
            roles={roles}
            name={`stageRole-${index}`}
            selected={value.roleId}
            required={false}
            roleIds={getAvailableRoleIds(rolesByOrganization, value.organizationIds)}
          />
        </p>
      </fieldset>

      <fieldset
        data-stage-panel="TARGET_ORG_ROLE"
        hidden={type !== 'TARGET_ORG_ROLE'}
        disabled={type !== 'TARGET_ORG_ROLE'}
      >
        <legend>配布先と同じ組織</legend>
        <RoleSelect
          roles={roles}
          name={`stageRole-${index}`}
          selected={value.roleId}
          required={true}
          roleIds={targetRoleIds}
        />
      </fieldset>

      <button type="button" data-remove-stage="">
        工程を削除
      </button>
    </fieldset>
  )
}
