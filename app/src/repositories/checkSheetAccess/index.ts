import type { Sql, TransactionSql } from 'postgres'
import type { RunAccessQuery, RunAccessRecord } from './types'

export interface CheckSheetAccessRepository {
  findManagedSheetIds(userId: string, checkSheetId?: string): Promise<string[]>
  findRunAccess(userId: string, query?: RunAccessQuery): Promise<RunAccessRecord[]>
}

/** 担当工程と実行対象への所属を、実行単位で取得する。 */
export async function findRunAccess(
  sql: Sql | TransactionSql, userId: string, { runId, checkSheetId }: RunAccessQuery = {},
): Promise<RunAccessRecord[]> {
  const records = await sql<RunAccessRecord[]>`
    WITH RECURSIVE
    memberships AS (
      SELECT master_value_id FROM user_master_values WHERE user_id = ${userId}
    ),
    runs AS (
      SELECT run.id, run.target_user_id, run.target_org_value_id, dispatch.check_sheet_id
      FROM check_sheet_runs AS run
      JOIN check_sheet_dispatches AS dispatch ON dispatch.id = run.dispatch_id
      WHERE true
        ${runId ? sql`AND run.id = ${runId}` : sql``}
        ${checkSheetId ? sql`AND dispatch.check_sheet_id = ${checkSheetId}` : sql``}
    ),
    target_ancestors(run_id, ancestor_id, depth, path) AS (
      SELECT runs.id, value.parent_id, 1, ARRAY[value.id]
      FROM runs JOIN master_values AS value ON value.id = runs.target_org_value_id
      WHERE value.parent_id IS NOT NULL
      UNION ALL
      SELECT ancestor.run_id, value.parent_id, ancestor.depth + 1, ancestor.path || value.id
      FROM target_ancestors AS ancestor
      JOIN master_values AS value ON value.id = ancestor.ancestor_id
      WHERE value.parent_id IS NOT NULL AND value.parent_id <> ALL(ancestor.path)
    ),
    assigned_stages AS (
      SELECT stage.run_id, stage.id
      FROM runs
      JOIN users AS actor ON actor.id = ${userId} AND actor.active
      JOIN check_sheet_run_groups AS stage ON stage.run_id = runs.id
      JOIN check_sheet_groups AS workflow ON workflow.id = stage.group_id
      WHERE (
        workflow.membership_type = 'STATIC'
        AND EXISTS (
          SELECT 1 FROM check_sheet_group_members AS member
          WHERE member.group_id = workflow.id AND member.user_id = ${userId}
        )
      ) OR (
        workflow.membership_type = 'DYNAMIC'
        AND EXISTS (
          SELECT 1
          FROM check_sheet_group_conditions AS condition
          WHERE condition.group_id = workflow.id
            AND (
              EXISTS (SELECT 1 FROM check_sheet_group_condition_values WHERE condition_id = condition.id)
              OR EXISTS (SELECT 1 FROM check_sheet_group_condition_references WHERE condition_id = condition.id)
            )
            AND NOT EXISTS (
              SELECT 1 FROM check_sheet_group_condition_values AS requirement
              WHERE requirement.condition_id = condition.id
                AND NOT EXISTS (
                  SELECT 1 FROM memberships WHERE master_value_id = requirement.master_value_id
                )
            )
            AND NOT EXISTS (
              SELECT 1 FROM check_sheet_group_condition_references AS requirement
              WHERE requirement.condition_id = condition.id
                AND NOT CASE requirement.source_type
                  WHEN 'TARGET_USER' THEN COALESCE(runs.target_user_id = ${userId}, false)
                  WHEN 'TARGET_ORG' THEN EXISTS (
                    SELECT 1 FROM memberships WHERE master_value_id = runs.target_org_value_id
                  )
                  WHEN 'TARGET_USER_MEMBERSHIP' THEN EXISTS (
                    SELECT 1
                    FROM user_master_values AS target
                    JOIN master_values AS value ON value.id = target.master_value_id
                    JOIN memberships ON memberships.master_value_id = value.id
                    WHERE target.user_id = runs.target_user_id
                      AND value.master_definition_id = requirement.master_definition_id
                  )
                  WHEN 'TARGET_ORG_ANCESTOR' THEN EXISTS (
                    SELECT 1 FROM target_ancestors AS ancestor
                    JOIN memberships ON memberships.master_value_id = ancestor.ancestor_id
                    WHERE ancestor.run_id = runs.id AND ancestor.depth = requirement.ancestor_depth
                  )
                  ELSE false
                END
            )
        )
      )
    )
    SELECT runs.id AS "runId", runs.check_sheet_id AS "checkSheetId",
      (COALESCE(runs.target_user_id = ${userId}, false) OR EXISTS (
        SELECT 1 FROM memberships WHERE master_value_id = runs.target_org_value_id
      )) AS "isTarget",
      ARRAY(SELECT stage.id FROM assigned_stages AS stage WHERE stage.run_id = runs.id) AS "assignedStageIds"
    FROM runs
  `
  return [...records]
}

export function createCheckSheetAccessRepository(db: Sql): CheckSheetAccessRepository {
  return {
    async findManagedSheetIds(userId: string, checkSheetId?: string): Promise<string[]> {
      const records = await db<{ id: string }[]>`
        SELECT check_sheet_id AS id FROM check_sheet_admins
        WHERE user_id = ${userId}
          ${checkSheetId ? db`AND check_sheet_id = ${checkSheetId}` : db``}
      `
      return records.map(({ id }) => id)
    },

    async findRunAccess(userId: string, query?: RunAccessQuery): Promise<RunAccessRecord[]> {
      return findRunAccess(db, userId, query)
    },
  }
}
