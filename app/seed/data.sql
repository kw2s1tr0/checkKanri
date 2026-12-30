-- 開発用。架空の店舗で、閉店作業から店長確認までの流れを試す。
DO $seed$
DECLARE
    store_clerk uuid;
    store_manager uuid;
    store_definition uuid;
    role_definition uuid;
    demo_store uuid;
    clerk_role uuid;
    manager_role uuid;
    close_sheet constant uuid := '6a4d3140-bd73-4fd7-afdd-c85021fc322a';
    close_version uuid;
    work_group uuid;
    review_group uuid;
    work_condition uuid;
    review_condition uuid;
    work_section uuid;
    lock_question uuid;
    close_dispatch uuid;
    close_run uuid;
    active_work_group uuid;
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
    VALUES ('STORE', '店舗')
    RETURNING id INTO store_definition;

    INSERT INTO master_definitions (code, name)
    VALUES ('ROLE', '役職')
    RETURNING id INTO role_definition;

    INSERT INTO master_values (master_definition_id, code, name)
    VALUES (store_definition, '001', 'デモ中央店')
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

    INSERT INTO check_sheet_versions (check_sheet_id, version_number)
    VALUES (close_sheet, 1)
    RETURNING id INTO close_version;

    INSERT INTO check_sheet_groups (
        check_sheet_version_id, name, membership_type, execution_order
    )
    VALUES (close_version, '閉店作業', 'DYNAMIC', 1)
    RETURNING id INTO work_group;

    INSERT INTO check_sheet_groups (
        check_sheet_version_id, name, membership_type, execution_order
    )
    VALUES (close_version, '店長確認', 'DYNAMIC', 2)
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

    INSERT INTO check_sheet_questions (check_sheet_version_id, node_type, question, display_order)
    VALUES (close_version, 'SECTION', '戸締まり', 1)
    RETURNING id INTO work_section;

    INSERT INTO check_sheet_questions (
        check_sheet_version_id, parent_id, node_type, question, display_order, required, answer_type
    )
    VALUES (close_version, work_section, 'QUESTION', '入口を施錠しましたか？', 1, true, 'TEXT')
    RETURNING id INTO lock_question;

    INSERT INTO check_sheet_dispatches (check_sheet_version_id, name, due_at, created_by)
    VALUES (close_version, '閉店チェックの配布', now() + interval '7 days', store_manager)
    RETURNING id INTO close_dispatch;

    INSERT INTO check_sheet_runs (
        check_sheet_version_id, dispatch_id, name, status, started_at, created_by, target_org_value_id
    )
    VALUES (
        close_version, close_dispatch, '閉店チェック（進行中）',
        'IN_PROGRESS', now(), store_manager, demo_store
    )
    RETURNING id INTO close_run;

    INSERT INTO check_sheet_run_groups (check_sheet_version_id, run_id, group_id, status)
    VALUES (close_version, close_run, work_group, 'IN_PROGRESS')
    RETURNING id INTO active_work_group;

    INSERT INTO check_sheet_run_groups (check_sheet_version_id, run_id, group_id)
    VALUES (close_version, close_run, review_group);

    INSERT INTO check_sheet_answers (check_sheet_version_id, run_group_id, question_id, answered_by, answer)
    VALUES (close_version, active_work_group, lock_question, store_clerk, '施錠済み');
END;
$seed$;

-- 全体管理者と、別店舗のユーザー・組織データを用意する。
DO $sample_users$
DECLARE
    store_definition uuid;
    department_definition uuid;
BEGIN
    INSERT INTO users (name, employee_code, role)
    VALUES ('デモ全体管理者', 'DEMO000', 'ADMIN')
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
    VALUES ('デモ南店スタッフ', 'DEMO003'), ('デモ南店店長', 'DEMO004')
    ON CONFLICT (employee_code) DO NOTHING;

    INSERT INTO master_definitions (code, name)
    VALUES ('DEPARTMENT', '部署')
    ON CONFLICT (code) DO NOTHING;

    SELECT id INTO STRICT store_definition FROM master_definitions WHERE code = 'STORE';
    SELECT id INTO STRICT department_definition FROM master_definitions WHERE code = 'DEPARTMENT';

    INSERT INTO master_values (master_definition_id, code, name)
    VALUES
        (store_definition, '002', 'デモ南店'),
        (department_definition, 'HQ', '本部'),
        (department_definition, 'OPERATIONS', '店舗運営部')
    ON CONFLICT (master_definition_id, code) DO NOTHING;

    INSERT INTO user_master_values (user_id, master_value_id)
    SELECT account.id, value.id
    FROM (VALUES
        ('DEMO000', 'DEPARTMENT', 'HQ'),
        ('DEMO001', 'DEPARTMENT', 'OPERATIONS'),
        ('DEMO002', 'DEPARTMENT', 'OPERATIONS'),
        ('DEMO003', 'DEPARTMENT', 'OPERATIONS'),
        ('DEMO003', 'STORE', '002'),
        ('DEMO003', 'ROLE', 'CLERK'),
        ('DEMO004', 'DEPARTMENT', 'OPERATIONS'),
        ('DEMO004', 'STORE', '002'),
        ('DEMO004', 'ROLE', 'MANAGER')
    ) AS membership(employee_code, definition_code, value_code)
    JOIN users AS account ON account.employee_code = membership.employee_code
    JOIN master_definitions AS definition ON definition.code = membership.definition_code
    JOIN master_values AS value
      ON value.master_definition_id = definition.id AND value.code = membership.value_code
    ON CONFLICT (user_id, master_value_id) DO NOTHING;
END;
$sample_users$;

-- 投入済みのデモにも、一覧と質問欄を試せる項目を追加する。
DO $sample_items$
DECLARE
    close_version uuid;
BEGIN
    SELECT id INTO close_version
    FROM check_sheet_versions
    WHERE check_sheet_id = '6a4d3140-bd73-4fd7-afdd-c85021fc322a'
      AND version_number = 1;

    IF close_version IS NULL THEN
        RETURN;
    END IF;

    INSERT INTO check_sheet_questions (check_sheet_version_id, node_type, question, display_order)
    VALUES
        (close_version, 'SECTION', '店内確認', 2),
        (close_version, 'SECTION', 'レジ締め', 3)
    ON CONFLICT ON CONSTRAINT check_sheet_questions_sibling_order_key DO NOTHING;

    INSERT INTO check_sheet_questions (
        check_sheet_version_id, parent_id, node_type, question, display_order, required, answer_type
    )
    SELECT close_version, parent.id, item.node_type, item.question,
           item.display_order, item.required, item.answer_type
    FROM (VALUES
        ('戸締まり', 'SECTION', '裏口・搬入口', 2, false, NULL),
        ('戸締まり', 'QUESTION', '窓の鍵を確認しましたか？', 3, true, 'TEXT'),
        ('戸締まり', 'QUESTION', '防犯警備をセットしましたか？', 4, true, 'TEXT'),
        ('戸締まり', 'QUESTION', '通用口を施錠しましたか？', 5, true, 'SINGLE_CHOICE'),
        ('店内確認', 'SECTION', '客席', 1, false, NULL),
        ('店内確認', 'QUESTION', '店内の照明を消しましたか？', 2, true, 'TEXT'),
        ('店内確認', 'QUESTION', '空調の電源を切りましたか？', 3, true, 'TEXT'),
        ('レジ締め', 'QUESTION', '売上を集計しましたか？', 1, true, 'TEXT'),
        ('レジ締め', 'QUESTION', '現金を金庫に入れましたか？', 2, true, 'TEXT'),
        ('レジ締め', 'QUESTION', 'レジ端末の電源を切りましたか？', 3, false, 'TEXT')
    ) AS item(section, node_type, question, display_order, required, answer_type)
    JOIN check_sheet_questions AS parent
      ON parent.check_sheet_version_id = close_version
      AND parent.parent_id IS NULL
      AND parent.node_type = 'SECTION'
      AND parent.question = item.section
    ON CONFLICT ON CONSTRAINT check_sheet_questions_sibling_order_key DO NOTHING;

    INSERT INTO check_sheet_questions (
        check_sheet_version_id, parent_id, node_type, question, display_order, required, answer_type
    )
    SELECT close_version, parent.id, 'QUESTION', item.question, item.display_order, true, 'TEXT'
    FROM (VALUES
        ('裏口・搬入口', '裏口を施錠しましたか？', 1),
        ('裏口・搬入口', '搬入口のシャッターを閉めましたか？', 2),
        ('客席', 'テーブルと椅子を片付けましたか？', 1),
        ('客席', '忘れ物がないか確認しましたか？', 2)
    ) AS item(section, question, display_order)
    JOIN check_sheet_questions AS parent
      ON parent.check_sheet_version_id = close_version
      AND parent.parent_id IS NOT NULL
      AND parent.node_type = 'SECTION'
      AND parent.question = item.section
    ON CONFLICT ON CONSTRAINT check_sheet_questions_sibling_order_key DO NOTHING;

    INSERT INTO check_sheet_question_options (
        check_sheet_version_id, question_id, label, display_order, comment_mode
    )
    SELECT close_version, question.id, choice.label, choice.display_order, choice.comment_mode
    FROM check_sheet_questions AS question
    CROSS JOIN (VALUES
        ('施錠済み', 1, 'NONE'),
        ('未施錠', 2, 'REQUIRED'),
        ('対象外', 3, 'OPTIONAL')
    ) AS choice(label, display_order, comment_mode)
    WHERE question.check_sheet_version_id = close_version
      AND question.answer_type = 'SINGLE_CHOICE'
      AND question.question = '通用口を施錠しましたか？'
    ON CONFLICT ON CONSTRAINT check_sheet_question_options_order_key DO NOTHING;
END;
$sample_items$;

-- 実行一覧で複数の店舗と進捗を確認できるように、配布と実行を追加する。
DO $sample_runs$
DECLARE
    current_dispatch constant uuid := '50a5d71c-888a-4c0b-9a06-3d557f1683ad';
    previous_dispatch constant uuid := '136fcf2f-1c2a-485d-9584-7020fb35d77e';
    close_version uuid;
    sheet_admin uuid;
    sample record;
    sample_run_id uuid;
BEGIN
    SELECT version.id, sheet.created_by INTO STRICT close_version, sheet_admin
    FROM check_sheet_versions AS version
    JOIN check_sheets AS sheet ON sheet.id = version.check_sheet_id
    WHERE sheet.id = '6a4d3140-bd73-4fd7-afdd-c85021fc322a'
      AND version.version_number = 1;

    INSERT INTO check_sheet_dispatches (id, check_sheet_version_id, name, due_at, created_by, created_at)
    VALUES
        (current_dispatch, close_version, '閉店チェックの追加配布', now() + interval '7 days', sheet_admin, now() - interval '1 hour'),
        (previous_dispatch, close_version, '前回の閉店チェック', now() - interval '1 day', sheet_admin, now() - interval '2 days')
    ON CONFLICT (id) DO NOTHING;

    FOR sample IN
        SELECT dispatch.id AS dispatch_id, dispatch.name AS dispatch_name,
               dispatch.created_at AS started_at, store.id AS store_id, store.name AS store_name,
               clerk.id AS clerk_id, manager.id AS manager_id,
               CASE WHEN dispatch.id = previous_dispatch THEN dispatch.created_at + interval '1 hour' END AS completed_at
        FROM check_sheet_dispatches AS dispatch
        CROSS JOIN (VALUES ('001', 'DEMO001', 'DEMO002'), ('002', 'DEMO003', 'DEMO004'))
            AS target(store_code, clerk_code, manager_code)
        JOIN master_definitions AS definition ON definition.code = 'STORE'
        JOIN master_values AS store ON store.master_definition_id = definition.id AND store.code = target.store_code
        JOIN users AS clerk ON clerk.employee_code = target.clerk_code
        JOIN users AS manager ON manager.employee_code = target.manager_code
        WHERE dispatch.id IN (current_dispatch, previous_dispatch)
    LOOP
        INSERT INTO check_sheet_runs (
            check_sheet_version_id, dispatch_id, name, status, started_at, completed_at, created_by, created_at, target_org_value_id
        )
        VALUES (
            close_version, sample.dispatch_id, sample.dispatch_name || '（' || sample.store_name || '）',
            CASE WHEN sample.completed_at IS NULL THEN 'IN_PROGRESS' ELSE 'COMPLETED' END,
            sample.started_at, sample.completed_at, sheet_admin, sample.started_at, sample.store_id
        )
        ON CONFLICT (dispatch_id, target_org_value_id) DO NOTHING
        RETURNING id INTO sample_run_id;

        IF sample_run_id IS NULL THEN
            CONTINUE;
        END IF;

        -- 進行中の実行では最初の工程を開始し、完了済みの実行には回答も用意する。
        WITH stages AS (
            INSERT INTO check_sheet_run_groups (
                check_sheet_version_id, run_id, group_id, status, completed_by, completed_at
            )
            SELECT close_version, sample_run_id, workflow.id,
                   CASE
                       WHEN sample.completed_at IS NOT NULL THEN 'COMPLETED'
                       WHEN workflow.execution_order = 1 THEN 'IN_PROGRESS'
                       ELSE 'PENDING'
                   END,
                   CASE WHEN sample.completed_at IS NOT NULL THEN
                       CASE WHEN workflow.execution_order = 1 THEN sample.clerk_id ELSE sample.manager_id END
                   END,
                   sample.completed_at
            FROM check_sheet_groups AS workflow
            WHERE workflow.check_sheet_version_id = close_version
            RETURNING id, completed_by, completed_at
        )
        INSERT INTO check_sheet_answers (
            check_sheet_version_id, run_group_id, question_id, selected_option_id,
            answered_by, answer, status, completed_at, completed_by
        )
        SELECT close_version, stages.id, question.id, choice.id, stages.completed_by,
               CASE WHEN question.answer_type = 'TEXT' THEN '確認済み' END,
               'COMPLETED', stages.completed_at, stages.completed_by
        FROM stages
        JOIN check_sheet_questions AS question ON question.check_sheet_version_id = close_version
          AND question.node_type = 'QUESTION'
        LEFT JOIN check_sheet_question_options AS choice ON choice.question_id = question.id
          AND choice.display_order = 1 AND choice.comment_mode = 'NONE'
        WHERE stages.completed_at IS NOT NULL
          AND (question.answer_type = 'TEXT' OR choice.id IS NOT NULL);
    END LOOP;
END;
$sample_runs$;
