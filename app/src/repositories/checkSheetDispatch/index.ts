import type { Sql, TransactionSql } from 'postgres'
import type { DispatchChoiceRecord, DispatchInsertRecord } from './types'

/** セクションの階層を共有しながら、配布の設問と選択肢を保存する。 */
async function saveQuestions(
  tx: TransactionSql,
  dispatchId: string,
  questions: DispatchInsertRecord['questions'],
): Promise<void> {
  const sectionIds: Map<string, string> = new Map()
  const siblingCounts: Map<string | null, number> = new Map()

  /** 同じセクション内で次に使う表示順を確保する。 */
  function nextOrder(parentId: string | null): number {
    const order: number = (siblingCounts.get(parentId) ?? 0) + 1
    siblingCounts.set(parentId, order)
    return order
  }

  for (const question of questions) {
    // 同じ階層のセクションを再利用し、初出の順に登録する。
    let parentId: string | null = null
    for (const [index, label] of question.sections.entries()) {
      const key: string = JSON.stringify(question.sections.slice(0, index + 1))
      let sectionId: string | undefined = sectionIds.get(key)
      if (sectionId === undefined) {
        // biome-ignore lint/performance/noAwaitInLoops: 親セクションの登録順と表示順を維持する。
        const [sectionRecord]: [{ id: string }] = await tx<[{ id: string }]>`
          INSERT INTO check_sheet_questions (dispatch_id, parent_id, node_type, question, display_order)
          VALUES (${dispatchId}, ${parentId}, 'SECTION', ${label}, ${nextOrder(parentId)})
          RETURNING id
        `
        sectionId = sectionRecord.id
        sectionIds.set(key, sectionId)
      }
      parentId = sectionId
    }

    const [itemRecord] = await tx<[{ id: string }]>`
      INSERT INTO check_sheet_questions (dispatch_id, parent_id, node_type, answer_type, question, display_order, required)
      VALUES (${dispatchId}, ${parentId}, 'QUESTION', ${question.answerType}, ${question.label},
              ${nextOrder(parentId)}, ${question.required})
      RETURNING id
    `
    if (question.options.length > 0) {
      const optionRecords = question.options.map(({ label, commentMode }, index) => ({
        dispatch_id: dispatchId,
        question_id: itemRecord.id,
        label,
        comment_mode: commentMode,
        display_order: index + 1,
      }))
      await tx`INSERT INTO check_sheet_question_options ${tx(optionRecords)}`
    }
  }
}

/** 配布の工程を順に登録し、工程ごとの担当条件を保存する。 */
async function saveStages(
  tx: TransactionSql,
  dispatchId: string,
  stages: DispatchInsertRecord['stages'],
): Promise<string[]> {
  const groupIds: string[] = []
  for (const [index, stage] of stages.entries()) {
    // biome-ignore lint/performance/noAwaitInLoops: 担当条件の登録には先に工程のIDが必要になる。
    const [groupRecord] = await tx<[{ id: string }]>`
      INSERT INTO check_sheet_groups (dispatch_id, name, membership_type, execution_order)
      VALUES (${dispatchId}, ${stage.name}, ${stage.roleId === null ? 'STATIC' : 'DYNAMIC'}, ${index + 1})
      RETURNING id
    `
    groupIds.push(groupRecord.id)
    if (stage.roleId === null) {
      const memberRecords = stage.memberIds.map((userId) => ({
        group_id: groupRecord.id,
        user_id: userId,
      }))
      await tx`INSERT INTO check_sheet_group_members ${tx(memberRecords)}`
    } else {
      const [conditionRecord] = await tx<[{ id: string }]>`
        INSERT INTO check_sheet_group_conditions (group_id) VALUES (${groupRecord.id}) RETURNING id
      `
      await tx`
        INSERT INTO check_sheet_group_condition_values (condition_id, master_value_id)
        VALUES (${conditionRecord.id}, ${stage.roleId})
      `
      await tx`
        INSERT INTO check_sheet_group_condition_references (condition_id, source_type)
        VALUES (${conditionRecord.id}, 'TARGET_ORG')
      `
    }
  }
  return groupIds
}

export interface CheckSheetDispatchRepository {
  /** 配布先に指定できる組織と、工程に指定できる役職を取得する。 */
  findMasterChoices(code: 'STORE' | 'ROLE'): Promise<DispatchChoiceRecord[]>

  /** 配布、設問、工程、配布先ごとの実行をまとめて登録する。 */
  create(record: DispatchInsertRecord, startedAt: Date): Promise<void>
}

/** 配布の選択肢取得と一括登録に使うリポジトリを生成する。 */
export function createCheckSheetDispatchRepository(db: Sql): CheckSheetDispatchRepository {
  return {
    async findMasterChoices(code: 'STORE' | 'ROLE'): Promise<DispatchChoiceRecord[]> {
      const records = await db<DispatchChoiceRecord[]>`
        SELECT value.id, value.name
        FROM master_values AS value
        JOIN master_definitions AS definition ON definition.id = value.master_definition_id
        WHERE definition.code = ${code}
        ORDER BY value.name, value.id
      `
      return [...records]
    },

    async create(record: DispatchInsertRecord, startedAt: Date): Promise<void> {
      await db.begin(async (tx): Promise<void> => {
        const [dispatchRecord] = await tx<[{ id: string }]>`
          INSERT INTO check_sheet_dispatches (check_sheet_id, name, due_at, created_by)
          VALUES (${record.checkSheetId}, ${record.name}, ${record.dueAt}, ${record.creatorId})
          RETURNING id
        `
        await saveQuestions(tx, dispatchRecord.id, record.questions)

        const groupIds: string[] = await saveStages(tx, dispatchRecord.id, record.stages)

        // 配布先ごとに実行を作り、最初の工程だけ開始する。
        for (const target of record.targets) {
          // biome-ignore lint/performance/noAwaitInLoops: 各実行のIDを取得してから、その実行の工程を登録する。
          const [runRecord] = await tx<[{ id: string }]>`
            INSERT INTO check_sheet_runs (
              dispatch_id, name, status, started_at, created_by, target_user_id, target_org_value_id
            ) VALUES (
              ${dispatchRecord.id}, ${record.name}, 'IN_PROGRESS', ${startedAt}, ${record.creatorId},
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
