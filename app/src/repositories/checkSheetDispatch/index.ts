import type { Sql, TransactionSql } from 'postgres'
import type {
  DispatchChoiceRecord,
  DispatchInsertRecord,
  DispatchOrganizationRecord,
} from './types'

/** フォームの親子関係と並び順を、配布内の設問とセクションとして保存する。 */
async function saveNodes(
  tx: TransactionSql,
  dispatchId: string,
  nodes: DispatchInsertRecord['nodes'],
): Promise<void> {
  const idsByKey: Map<string, string> = new Map()
  const siblingCounts: Map<string | null, number> = new Map()

  for (const node of nodes) {
    const parentId: string | null =
      node.parentKey === null ? null : (idsByKey.get(node.parentKey) ?? null)
    if (node.parentKey !== null && parentId === null) {
      throw new Error('Section must be saved before its children.')
    }
    const order: number = (siblingCounts.get(parentId) ?? 0) + 1
    siblingCounts.set(parentId, order)
    const answerType = node.type === 'QUESTION' ? node.answerType : null

    // biome-ignore lint/performance/noAwaitInLoops: 親セクションのIDを取得してから子を登録する。
    const [nodeRecord] = await tx<[{ id: string }]>`
      INSERT INTO check_sheet_questions (dispatch_id, parent_id, node_type, answer_type, question, display_order)
      VALUES (${dispatchId}, ${parentId}, ${node.type}, ${answerType}, ${node.label}, ${order})
      RETURNING id
    `
    idsByKey.set(node.key, nodeRecord.id)
    if (node.type === 'QUESTION' && node.options.length > 0) {
      const optionRecords = node.options.map(({ label, commentMode }, index) => ({
        dispatch_id: dispatchId,
        question_id: nodeRecord.id,
        label,
        comment_mode: commentMode,
        display_order: index + 1,
      }))
      await tx`INSERT INTO check_sheet_question_options ${tx(optionRecords)}`
    }
  }
}

/** 工程の担当条件を1組登録する。同じ条件内の所属、役職、配布先はすべて一致させる。 */
async function saveStageCondition(
  tx: TransactionSql,
  groupId: string,
  valueIds: string[],
  reference?: 'TARGET_USER' | 'TARGET_ORG',
): Promise<void> {
  const [conditionRecord] = await tx<[{ id: string }]>`
    INSERT INTO check_sheet_group_conditions (group_id) VALUES (${groupId}) RETURNING id
  `
  if (valueIds.length > 0) {
    const valueRecords = valueIds.map((id) => ({
      condition_id: conditionRecord.id,
      master_value_id: id,
    }))
    await tx`INSERT INTO check_sheet_group_condition_values ${tx(valueRecords)}`
  }
  if (reference) {
    await tx`
      INSERT INTO check_sheet_group_condition_references (condition_id, source_type)
      VALUES (${conditionRecord.id}, ${reference})
    `
  }
}

/** 工程の担当方式を、固定した担当者かマスタ条件として登録する。 */
async function saveStageAssignee(
  tx: TransactionSql,
  groupId: string,
  assignee: DispatchInsertRecord['stages'][number]['assignee'],
  firstStage: boolean,
): Promise<void> {
  switch (assignee.type) {
    case 'USER': {
      if (firstStage) {
        await saveStageCondition(tx, groupId, [], 'TARGET_USER')
      } else {
        const memberRecords = assignee.userIds.map((userId) => ({
          group_id: groupId,
          user_id: userId,
        }))
        await tx`INSERT INTO check_sheet_group_members ${tx(memberRecords)}`
      }
      return
    }
    case 'ORGANIZATION': {
      const roles: string[] = assignee.roleId ? [assignee.roleId] : []
      if (firstStage) {
        await saveStageCondition(tx, groupId, roles, 'TARGET_ORG')
      } else {
        // 組織を条件ごとに分けることで、いずれかに所属すれば担当になる。
        for (const organizationId of assignee.organizationIds) {
          // biome-ignore lint/performance/noAwaitInLoops: 同じトランザクションで各組織の条件を順に登録する。
          await saveStageCondition(tx, groupId, [organizationId, ...roles])
        }
      }
      return
    }
    case 'TARGET_ORG_ROLE':
      await saveStageCondition(tx, groupId, [assignee.roleId], 'TARGET_ORG')
      return
    default:
      throw new Error('Unexpected stage assignee.')
  }
}

/** 初回は実行ごとの配布先に絞り、後続は工程に指定された担当条件を保存する。 */
async function saveStages(
  tx: TransactionSql,
  dispatchId: string,
  stages: DispatchInsertRecord['stages'],
): Promise<string[]> {
  const groupIds: string[] = []
  for (const [index, { name, assignee }] of stages.entries()) {
    const firstStage: boolean = index === 0
    const fixedUsers: boolean = !firstStage && assignee.type === 'USER'
    // biome-ignore lint/performance/noAwaitInLoops: 工程のIDを取得してから担当条件を登録する。
    const [groupRecord] = await tx<[{ id: string }]>`
      INSERT INTO check_sheet_groups (dispatch_id, name, membership_type, execution_order)
      VALUES (${dispatchId}, ${name}, ${fixedUsers ? 'STATIC' : 'DYNAMIC'}, ${index + 1})
      RETURNING id
    `
    groupIds.push(groupRecord.id)

    await saveStageAssignee(tx, groupRecord.id, assignee, firstStage)
  }
  return groupIds
}

export interface CheckSheetDispatchRepository {
  /** 組織ツリーと、各組織・配下の有効な所属者が持つ役職を取得する。 */
  findOrganizations(): Promise<DispatchOrganizationRecord[]>

  /** 工程の担当条件に指定できる役職を取得する。 */
  findRoles(): Promise<DispatchChoiceRecord[]>

  /** 配布、設問、工程、配布先ごとの実行をまとめて登録する。 */
  create(record: DispatchInsertRecord): Promise<void>
}

/** 配布の選択肢取得と一括登録に使うリポジトリを生成する。 */
export function createCheckSheetDispatchRepository(db: Sql): CheckSheetDispatchRepository {
  return {
    async findOrganizations(): Promise<DispatchOrganizationRecord[]> {
      const records = await db<DispatchOrganizationRecord[]>`
        WITH RECURSIVE organizations AS (
          SELECT value.id, value.code, value.name, value.parent_id, ARRAY[value.name::text] AS path
          FROM master_values AS value
          JOIN master_definitions AS definition ON definition.id = value.master_definition_id
          WHERE definition.code = 'ORGANIZATION' AND value.parent_id IS NULL
          UNION ALL
          SELECT child.id, child.code, child.name, child.parent_id, parent.path || child.name::text
          FROM organizations AS parent
          JOIN master_values AS child ON child.parent_id = parent.id
        ),
        memberships (user_id, organization_id) AS (
          SELECT member.user_id, organization.id
          FROM organizations AS organization
          JOIN user_master_values AS member ON member.master_value_id = organization.id
          JOIN users AS account ON account.id = member.user_id AND account.active
          UNION
          SELECT membership.user_id, organization.parent_id
          FROM memberships AS membership
          JOIN organizations AS organization ON organization.id = membership.organization_id
          WHERE organization.parent_id IS NOT NULL
        ),
        organization_roles AS (
          SELECT membership.organization_id, array_agg(DISTINCT role.id) AS role_ids
          FROM memberships AS membership
          JOIN user_master_values AS assignment ON assignment.user_id = membership.user_id
          JOIN master_values AS role ON role.id = assignment.master_value_id
          JOIN master_definitions AS definition ON definition.id = role.master_definition_id
          WHERE definition.code = 'ROLE'
          GROUP BY membership.organization_id
        )
        SELECT organization.id, organization.code, organization.name, organization.path,
               organization.parent_id AS "parentId",
               COALESCE(roles.role_ids, ARRAY[]::uuid[]) AS "roleIds"
        FROM organizations AS organization
        LEFT JOIN organization_roles AS roles ON roles.organization_id = organization.id
        ORDER BY organization.path, organization.code, organization.id
      `
      return [...records]
    },

    async findRoles(): Promise<DispatchChoiceRecord[]> {
      const records = await db<DispatchChoiceRecord[]>`
        SELECT value.id, value.name
        FROM master_values AS value
        JOIN master_definitions AS definition ON definition.id = value.master_definition_id
        WHERE definition.code = 'ROLE'
        ORDER BY value.name, value.id
      `
      return [...records]
    },

    async create(record: DispatchInsertRecord): Promise<void> {
      await db.begin(async (tx): Promise<void> => {
        const [dispatchRecord] = await tx<[{ id: string }]>`
          INSERT INTO check_sheet_dispatches (check_sheet_id, name, starts_at, due_at, created_by)
          VALUES (${record.checkSheetId}, ${record.name}, ${record.startsAt}, ${record.dueAt}, ${record.creatorId})
          RETURNING id
        `
        await saveNodes(tx, dispatchRecord.id, record.nodes)

        const groupIds: string[] = await saveStages(tx, dispatchRecord.id, record.stages)

        // 配布先ごとに実行を作り、開始後の最初の担当工程を登録する。
        for (const target of record.targets) {
          // biome-ignore lint/performance/noAwaitInLoops: 各実行のIDを取得してから、その実行の工程を登録する。
          const [runRecord] = await tx<[{ id: string }]>`
            INSERT INTO check_sheet_runs (
              dispatch_id, name, status, started_at, created_by, target_user_id, target_org_value_id
            ) VALUES (
              ${dispatchRecord.id}, ${record.name}, 'IN_PROGRESS', ${record.startsAt}, ${record.creatorId},
              ${target.type === 'USER' ? target.id : null}, ${target.type === 'ORGANIZATION' ? target.id : null}
            ) RETURNING id
          `
          const stageRecords = groupIds.map((groupId, index) => ({
            dispatch_id: dispatchRecord.id,
            run_id: runRecord.id,
            group_id: groupId,
            status: index === 0 ? 'IN_PROGRESS' : 'PENDING',
          }))
          await tx`INSERT INTO check_sheet_run_groups ${tx(stageRecords)}`
        }
      })
    },
  }
}
