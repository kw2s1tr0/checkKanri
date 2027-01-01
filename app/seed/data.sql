-- 開発用。架空の店舗で、閉店作業から店長確認までの流れを試す。
DO $seed$
DECLARE
    store_clerk uuid;
    store_manager uuid;
    organization_definition uuid;
    role_definition uuid;
    demo_store uuid;
    clerk_role uuid;
    manager_role uuid;
    close_sheet constant uuid := '6a4d3140-bd73-4fd7-afdd-c85021fc322a';
BEGIN
    -- 固定のデモ社員 ID を目印に、投入済みの場合は基本データを追加しない。
    INSERT INTO users (id, name, employee_code)
    VALUES ('8cc963ea-e8d5-4bfc-8589-8e47099405df', 'デモスタッフ', 'DEMO001')
    ON CONFLICT (id) DO NOTHING
    RETURNING id INTO store_clerk;

    IF store_clerk IS NULL THEN
        RAISE NOTICE '開発用データは投入済みです。';
        RETURN;
    END IF;

    INSERT INTO users (name, employee_code)
    VALUES ('デモ店長', 'DEMO002')
    RETURNING id INTO store_manager;

    INSERT INTO master_definitions (code, name)
    VALUES ('ORGANIZATION', '組織')
    RETURNING id INTO organization_definition;

    INSERT INTO master_definitions (code, name)
    VALUES ('ROLE', '役職')
    RETURNING id INTO role_definition;

    INSERT INTO master_values (master_definition_id, code, name)
    VALUES (organization_definition, '001', 'デモ中央店')
    RETURNING id INTO demo_store;

    INSERT INTO master_values (master_definition_id, code, name)
    VALUES (role_definition, 'CLERK', 'スタッフ')
    RETURNING id INTO clerk_role;

    INSERT INTO master_values (master_definition_id, code, name)
    VALUES (role_definition, 'MANAGER', '店長')
    RETURNING id INTO manager_role;

    INSERT INTO user_master_values (user_id, master_value_id)
    VALUES
        (store_clerk, demo_store),
        (store_clerk, clerk_role),
        (store_manager, demo_store),
        (store_manager, manager_role);

    INSERT INTO check_sheets (id, name, created_by)
    VALUES (close_sheet, '閉店チェック', store_manager);

    INSERT INTO check_sheet_admins (check_sheet_id, user_id)
    VALUES (close_sheet, store_manager);
END;
$seed$;

-- 全体管理者と、本部・部署・店舗の階層に所属するユーザーを用意する。
DO $sample_users$
DECLARE
    organization_definition uuid;
    headquarters_id uuid;
    operations_id uuid;
BEGIN
    INSERT INTO users (id, name, employee_code, role)
    VALUES ('fc22ef90-be73-4c23-8c37-138f45984b05', 'デモ全体管理者', 'DEMO000', 'ADMIN')
    ON CONFLICT (employee_code) DO NOTHING;

    -- 旧シードのデモ店長は、全体管理者を初めて追加するときにシート管理者だけにする。
    IF FOUND THEN
        UPDATE users AS account
        SET role = 'MEMBER'
        FROM check_sheets AS sheet
        WHERE sheet.id = '6a4d3140-bd73-4fd7-afdd-c85021fc322a'
          AND sheet.created_by = account.id
          AND account.employee_code = 'DEMO002'
          AND account.role = 'ADMIN';
    END IF;

    INSERT INTO users (name, employee_code)
    VALUES
        ('デモ南店スタッフ', 'DEMO003'),
        ('デモ南店店長', 'DEMO004'),
        ('デモ総務担当', 'DEMO005'),
        ('デモ総務主任', 'DEMO006'),
        ('デモ店舗運営担当', 'DEMO007'),
        ('デモ南店設備担当', 'DEMO008')
    ON CONFLICT (employee_code) DO NOTHING;

    INSERT INTO master_definitions (code, name)
    VALUES ('ORGANIZATION', '組織')
    ON CONFLICT (code) DO NOTHING;

    SELECT id INTO STRICT organization_definition FROM master_definitions WHERE code = 'ORGANIZATION';

    -- 旧seedの部署と店舗はIDを維持し、既存実行や所属の参照を引き継ぐ。
    UPDATE master_values AS value
    SET master_definition_id = organization_definition
    FROM master_definitions AS legacy
    WHERE legacy.id = value.master_definition_id
      AND (legacy.code, value.code) IN (
          ('STORE', '001'), ('STORE', '002'), ('DEPARTMENT', 'HQ'), ('DEPARTMENT', 'OPERATIONS')
      )
      AND value.parent_id IS NULL
      AND NOT EXISTS (
          SELECT 1 FROM master_values AS current
          WHERE current.master_definition_id = organization_definition AND current.code = value.code
      );

    INSERT INTO master_values (master_definition_id, code, name)
    VALUES (organization_definition, 'HQ', '本部')
    ON CONFLICT (master_definition_id, code) DO NOTHING;
    SELECT id INTO STRICT headquarters_id
    FROM master_values WHERE master_definition_id = organization_definition AND code = 'HQ';

    INSERT INTO master_values (master_definition_id, code, name, parent_id)
    VALUES
        (organization_definition, 'OPERATIONS', '店舗運営部', headquarters_id),
        (organization_definition, 'ADMINISTRATION', '総務部', headquarters_id)
    ON CONFLICT (master_definition_id, code) DO UPDATE SET parent_id = EXCLUDED.parent_id;
    SELECT id INTO STRICT operations_id
    FROM master_values WHERE master_definition_id = organization_definition AND code = 'OPERATIONS';

    INSERT INTO master_values (master_definition_id, code, name, parent_id)
    VALUES
        (organization_definition, '001', 'デモ中央店', operations_id),
        (organization_definition, '002', 'デモ南店', operations_id)
    ON CONFLICT (master_definition_id, code) DO UPDATE SET parent_id = EXCLUDED.parent_id;

    -- 組織ごとに役職候補が異なる例を用意する。
    INSERT INTO master_values (master_definition_id, code, name)
    SELECT definition.id, role.code, role.name
    FROM master_definitions AS definition
    CROSS JOIN (VALUES
        ('GENERAL_AFFAIRS_LEAD', '総務主任'),
        ('OPERATIONS_COORDINATOR', '店舗運営担当'),
        ('FACILITIES_CLERK', '設備担当')
    ) AS role(code, name)
    WHERE definition.code = 'ROLE'
    ON CONFLICT (master_definition_id, code) DO NOTHING;

    INSERT INTO user_master_values (user_id, master_value_id)
    SELECT account.id, value.id
    FROM (VALUES
        ('DEMO000', 'ORGANIZATION', 'HQ'),
        ('DEMO003', 'ORGANIZATION', '002'),
        ('DEMO003', 'ROLE', 'CLERK'),
        ('DEMO004', 'ORGANIZATION', '002'),
        ('DEMO004', 'ROLE', 'MANAGER'),
        ('DEMO005', 'ORGANIZATION', 'ADMINISTRATION'),
        ('DEMO005', 'ROLE', 'CLERK'),
        ('DEMO006', 'ORGANIZATION', 'ADMINISTRATION'),
        ('DEMO006', 'ROLE', 'GENERAL_AFFAIRS_LEAD'),
        ('DEMO007', 'ORGANIZATION', 'OPERATIONS'),
        ('DEMO007', 'ROLE', 'OPERATIONS_COORDINATOR'),
        ('DEMO008', 'ORGANIZATION', '002'),
        ('DEMO008', 'ROLE', 'FACILITIES_CLERK')
    ) AS membership(employee_code, definition_code, value_code)
    JOIN users AS account ON account.employee_code = membership.employee_code
    JOIN master_definitions AS definition ON definition.code = membership.definition_code
    JOIN master_values AS value
      ON value.master_definition_id = definition.id AND value.code = membership.value_code
    ON CONFLICT (user_id, master_value_id) DO NOTHING;
END;
$sample_users$;

-- チェックシート一覧で、配布前のシートも確認できるようにする。
WITH new_sheets AS (
    INSERT INTO check_sheets (id, name, description, created_by)
    SELECT sample.id, sample.name, sample.description, account.id
    FROM (VALUES
        ('18b9dbab-c38f-4dd5-8976-c369c297409a'::uuid, '開店チェック', '開店前に店内の清掃やレジの準備を確認します。'),
        ('cac509fd-65bc-4a35-a122-4ff99f30feb1'::uuid, '月次設備点検', '毎月、空調・照明・防災設備の状態を確認します。')
    ) AS sample(id, name, description)
    JOIN users AS account ON account.employee_code = 'DEMO002'
    ON CONFLICT (id) DO NOTHING
    RETURNING id, created_by
)
INSERT INTO check_sheet_admins (check_sheet_id, user_id)
SELECT id, created_by FROM new_sheets;

-- 配布ごとに設問と工程を作り、その配布に店舗ごとの実行を用意する。
DO $sample_dispatches$
DECLARE
    close_sheet constant uuid := '6a4d3140-bd73-4fd7-afdd-c85021fc322a';
    initial_dispatch constant uuid := 'a0d81d8d-5aec-46bb-9b18-314dd042d778';
    sheet_admin uuid;
    clerk_role uuid;
    manager_role uuid;
    work_group uuid;
    review_group uuid;
    work_condition uuid;
    review_condition uuid;
    sample record;
    target record;
    sample_run_id uuid;
BEGIN
    SELECT created_by INTO STRICT sheet_admin FROM check_sheets WHERE id = close_sheet;
    SELECT value.id INTO STRICT clerk_role
    FROM master_values AS value
    JOIN master_definitions AS definition ON definition.id = value.master_definition_id
    WHERE definition.code = 'ROLE' AND value.code = 'CLERK';
    SELECT value.id INTO STRICT manager_role
    FROM master_values AS value
    JOIN master_definitions AS definition ON definition.id = value.master_definition_id
    WHERE definition.code = 'ROLE' AND value.code = 'MANAGER';

    FOR sample IN
        SELECT * FROM (VALUES
            (initial_dispatch, '閉店チェックの配布',
                now(), NULL, now() + interval '7 days'),
            ('50a5d71c-888a-4c0b-9a06-3d557f1683ad'::uuid, '閉店チェックの追加配布',
                now() - interval '1 hour', NULL, now() + interval '7 days'),
            ('136fcf2f-1c2a-485d-9584-7020fb35d77e'::uuid, '前回の閉店チェック',
                now() - interval '2 days', now() - interval '47 hours', now() - interval '1 day')
        ) AS data(id, name, started_at, completed_at, due_at)
    LOOP
        INSERT INTO check_sheet_dispatches (
            id, check_sheet_id, name, starts_at, due_at, created_by, created_at
        )
        VALUES (
            sample.id, close_sheet, sample.name, sample.started_at, sample.due_at, sheet_admin, sample.started_at
        )
        ON CONFLICT (id) DO NOTHING;

        IF NOT FOUND THEN
            CONTINUE;
        END IF;

        INSERT INTO check_sheet_groups (
            dispatch_id, name, membership_type, execution_order
        )
        VALUES (sample.id, '閉店作業', 'DYNAMIC', 1)
        RETURNING id INTO work_group;

        INSERT INTO check_sheet_groups (
            dispatch_id, name, membership_type, execution_order
        )
        VALUES (sample.id, '店長確認', 'DYNAMIC', 2)
        RETURNING id INTO review_group;

        -- どちらの工程も実行の対象店舗で絞り込み、必要な役職を指定する。
        INSERT INTO check_sheet_group_conditions (group_id)
        VALUES (work_group)
        RETURNING id INTO work_condition;

        INSERT INTO check_sheet_group_conditions (group_id)
        VALUES (review_group)
        RETURNING id INTO review_condition;

        INSERT INTO check_sheet_group_condition_references (condition_id, source_type)
        VALUES
            (work_condition, 'TARGET_ORG'),
            (review_condition, 'TARGET_ORG');

        INSERT INTO check_sheet_group_condition_values (condition_id, master_value_id)
        VALUES
            (work_condition, clerk_role),
            (review_condition, manager_role);

        INSERT INTO check_sheet_questions (dispatch_id, node_type, question, display_order)
        VALUES
            (sample.id, 'SECTION', '戸締まり', 1),
            (sample.id, 'SECTION', '店内確認', 2),
            (sample.id, 'SECTION', 'レジ締め', 3);

        INSERT INTO check_sheet_questions (
            dispatch_id, parent_id, node_type, question, display_order, answer_type
        )
        SELECT sample.id, parent.id, item.node_type, item.question,
               item.display_order, item.answer_type
        FROM (VALUES
            ('戸締まり', 'QUESTION', '入口を施錠しましたか？', 1, 'TEXT'),
            ('戸締まり', 'SECTION', '裏口・搬入口', 2, NULL),
            ('戸締まり', 'QUESTION', '窓の鍵を確認しましたか？', 3, 'TEXT'),
            ('戸締まり', 'QUESTION', '防犯警備をセットしましたか？', 4, 'TEXT'),
            ('戸締まり', 'QUESTION', '通用口を施錠しましたか？', 5, 'SINGLE_CHOICE'),
            ('店内確認', 'SECTION', '客席', 1, NULL),
            ('店内確認', 'QUESTION', '店内の照明を消しましたか？', 2, 'TEXT'),
            ('店内確認', 'QUESTION', '空調の電源を切りましたか？', 3, 'TEXT'),
            ('レジ締め', 'QUESTION', '売上を集計しましたか？', 1, 'TEXT'),
            ('レジ締め', 'QUESTION', '現金を金庫に入れましたか？', 2, 'TEXT'),
            ('レジ締め', 'QUESTION', 'レジ端末の電源を切りましたか？', 3, 'TEXT')
        ) AS item(section, node_type, question, display_order, answer_type)
        JOIN check_sheet_questions AS parent
          ON parent.dispatch_id = sample.id
          AND parent.parent_id IS NULL
          AND parent.node_type = 'SECTION'
          AND parent.question = item.section;

        INSERT INTO check_sheet_questions (
            dispatch_id, parent_id, node_type, question, display_order, answer_type
        )
        SELECT sample.id, parent.id, 'QUESTION', item.question, item.display_order, 'TEXT'
        FROM (VALUES
            ('裏口・搬入口', '裏口を施錠しましたか？', 1),
            ('裏口・搬入口', '搬入口のシャッターを閉めましたか？', 2),
            ('客席', 'テーブルと椅子を片付けましたか？', 1),
            ('客席', '忘れ物がないか確認しましたか？', 2)
        ) AS item(section, question, display_order)
        JOIN check_sheet_questions AS parent
          ON parent.dispatch_id = sample.id
          AND parent.parent_id IS NOT NULL
          AND parent.node_type = 'SECTION'
          AND parent.question = item.section;

        INSERT INTO check_sheet_question_options (
            dispatch_id, question_id, label, display_order, comment_mode
        )
        SELECT sample.id, question.id, choice.label, choice.display_order, choice.comment_mode
        FROM check_sheet_questions AS question
        CROSS JOIN (VALUES
            ('施錠済み', 1, 'NONE'),
            ('未施錠', 2, 'REQUIRED'),
            ('対象外', 3, 'OPTIONAL')
        ) AS choice(label, display_order, comment_mode)
        WHERE question.dispatch_id = sample.id
          AND question.answer_type = 'SINGLE_CHOICE'
          AND question.question = '通用口を施錠しましたか？';

        -- 最初の配布は中央店だけ、残りの配布は2店舗を対象にする。
        FOR target IN
            SELECT store.id AS store_id, store.name AS store_name, clerk.id AS clerk_id, manager.id AS manager_id
            FROM (VALUES ('001', 'DEMO001', 'DEMO002'), ('002', 'DEMO003', 'DEMO004'))
                AS members(store_code, clerk_code, manager_code)
            JOIN master_definitions AS definition ON definition.code = 'ORGANIZATION'
            JOIN master_values AS store ON store.master_definition_id = definition.id AND store.code = members.store_code
            JOIN users AS clerk ON clerk.employee_code = members.clerk_code
            JOIN users AS manager ON manager.employee_code = members.manager_code
            WHERE sample.id <> initial_dispatch OR members.store_code = '001'
        LOOP
            INSERT INTO check_sheet_runs (
                dispatch_id, name, status, started_at, completed_at, created_by, created_at, target_org_value_id
            )
            VALUES (
                sample.id, sample.name || '（' || target.store_name || '）',
                CASE WHEN sample.completed_at IS NULL THEN 'IN_PROGRESS' ELSE 'COMPLETED' END,
                sample.started_at, sample.completed_at, sheet_admin, sample.started_at, target.store_id
            )
            RETURNING id INTO sample_run_id;

            -- 進行中の実行では最初の工程を開始し、完了済みの実行には回答も用意する。
            WITH stages AS (
                INSERT INTO check_sheet_run_groups (
                    dispatch_id, run_id, group_id, status, completed_by, completed_at
                )
                SELECT sample.id, sample_run_id, workflow.id,
                       CASE
                           WHEN sample.completed_at IS NOT NULL THEN 'COMPLETED'
                           WHEN workflow.execution_order = 1 THEN 'IN_PROGRESS'
                           ELSE 'PENDING'
                       END,
                       CASE WHEN sample.completed_at IS NOT NULL THEN
                           CASE WHEN workflow.execution_order = 1 THEN target.clerk_id ELSE target.manager_id END
                       END,
                       sample.completed_at
                FROM check_sheet_groups AS workflow
                WHERE workflow.dispatch_id = sample.id
                RETURNING id, completed_by, completed_at
            )
            INSERT INTO check_sheet_answers (
                dispatch_id, run_group_id, question_id, selected_option_id,
                answered_by, answer, status, completed_at, completed_by
            )
            SELECT sample.id, stages.id, question.id, choice.id, stages.completed_by,
                   CASE WHEN question.answer_type = 'TEXT' THEN '確認済み' END,
                   'COMPLETED', stages.completed_at, stages.completed_by
            FROM stages
            JOIN check_sheet_questions AS question ON question.dispatch_id = sample.id
              AND question.node_type = 'QUESTION'
            LEFT JOIN check_sheet_question_options AS choice ON choice.question_id = question.id
              AND choice.display_order = 1 AND choice.comment_mode = 'NONE'
            WHERE stages.completed_at IS NOT NULL
              AND (question.answer_type = 'TEXT' OR choice.id IS NOT NULL);

            IF sample.id = initial_dispatch THEN
                INSERT INTO check_sheet_answers (dispatch_id, run_group_id, question_id, answered_by, answer)
                SELECT sample.id, stage.id, question.id, target.clerk_id, '施錠済み'
                FROM check_sheet_run_groups AS stage
                JOIN check_sheet_questions AS question ON question.dispatch_id = stage.dispatch_id
                  AND question.question = '入口を施錠しましたか？'
                WHERE stage.run_id = sample_run_id AND stage.group_id = work_group;
            END IF;
        END LOOP;
    END LOOP;
END;
$sample_dispatches$;
