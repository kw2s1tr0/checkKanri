-- 開発用。架空の店舗で、閉店作業から店長確認までの流れを試す。
DO $seed$
DECLARE
    demo_tenant uuid;
    store_clerk uuid;
    store_manager uuid;
    store_definition uuid;
    role_definition uuid;
    demo_store uuid;
    clerk_role uuid;
    manager_role uuid;
    close_sheet uuid;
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
    -- 固定のテナント ID を目印に、投入済みの場合は何も追加しない。
    INSERT INTO tenants (id, name)
    VALUES ('6a4d3140-bd73-4fd7-afdd-c85021fc322a', 'デモ商店（架空）')
    ON CONFLICT (id) DO NOTHING
    RETURNING id INTO demo_tenant;

    IF demo_tenant IS NULL THEN
        RAISE NOTICE '開発用データは投入済みです。';
        RETURN;
    END IF;

    INSERT INTO users (tenant_id, name, employee_code)
    VALUES (demo_tenant, 'デモスタッフ', 'DEMO001')
    RETURNING id INTO store_clerk;

    INSERT INTO users (tenant_id, name, employee_code, role)
    VALUES (demo_tenant, 'デモ店長', 'DEMO002', 'ADMIN')
    RETURNING id INTO store_manager;

    INSERT INTO master_definitions (tenant_id, code, name)
    VALUES (demo_tenant, 'STORE', '店舗')
    RETURNING id INTO store_definition;

    INSERT INTO master_definitions (tenant_id, code, name)
    VALUES (demo_tenant, 'ROLE', '役職')
    RETURNING id INTO role_definition;

    INSERT INTO master_values (tenant_id, master_definition_id, code, name)
    VALUES (demo_tenant, store_definition, '001', 'デモ中央店')
    RETURNING id INTO demo_store;

    INSERT INTO master_values (tenant_id, master_definition_id, code, name)
    VALUES (demo_tenant, role_definition, 'CLERK', 'スタッフ')
    RETURNING id INTO clerk_role;

    INSERT INTO master_values (tenant_id, master_definition_id, code, name)
    VALUES (demo_tenant, role_definition, 'MANAGER', '店長')
    RETURNING id INTO manager_role;

    INSERT INTO user_master_values (tenant_id, user_id, master_value_id)
    VALUES
        (demo_tenant, store_clerk, demo_store),
        (demo_tenant, store_clerk, clerk_role),
        (demo_tenant, store_manager, demo_store),
        (demo_tenant, store_manager, manager_role);

    INSERT INTO check_sheets (tenant_id, name, created_by)
    VALUES (demo_tenant, '閉店チェック', store_manager)
    RETURNING id INTO close_sheet;

    INSERT INTO check_sheet_admins (tenant_id, check_sheet_id, user_id)
    VALUES (demo_tenant, close_sheet, store_manager);

    INSERT INTO check_sheet_versions (tenant_id, check_sheet_id, version_number)
    VALUES (demo_tenant, close_sheet, 1)
    RETURNING id INTO close_version;

    INSERT INTO check_sheet_groups (
        tenant_id, check_sheet_version_id, name, membership_type, execution_order
    )
    VALUES (demo_tenant, close_version, '閉店作業', 'DYNAMIC', 1)
    RETURNING id INTO work_group;

    INSERT INTO check_sheet_groups (
        tenant_id, check_sheet_version_id, name, membership_type, execution_order
    )
    VALUES (demo_tenant, close_version, '店長確認', 'DYNAMIC', 2)
    RETURNING id INTO review_group;

    -- どちらの工程も実行の対象店舗で絞り込み、必要な役職を指定する。
    INSERT INTO check_sheet_group_conditions (tenant_id, group_id)
    VALUES (demo_tenant, work_group)
    RETURNING id INTO work_condition;

    INSERT INTO check_sheet_group_conditions (tenant_id, group_id)
    VALUES (demo_tenant, review_group)
    RETURNING id INTO review_condition;

    INSERT INTO check_sheet_group_condition_references (tenant_id, condition_id, source_type)
    VALUES
        (demo_tenant, work_condition, 'TARGET_ORG'),
        (demo_tenant, review_condition, 'TARGET_ORG');

    INSERT INTO check_sheet_group_condition_values (tenant_id, condition_id, master_value_id)
    VALUES
        (demo_tenant, work_condition, clerk_role),
        (demo_tenant, review_condition, manager_role);

    INSERT INTO check_sheet_questions (tenant_id, check_sheet_version_id, node_type, question, display_order)
    VALUES (demo_tenant, close_version, 'SECTION', '戸締まり', 1)
    RETURNING id INTO work_section;

    INSERT INTO check_sheet_questions (
        tenant_id, check_sheet_version_id, parent_id, node_type, question, display_order, required, answer_type
    )
    VALUES (demo_tenant, close_version, work_section, 'QUESTION', '入口を施錠しましたか？', 1, true, 'TEXT')
    RETURNING id INTO lock_question;

    INSERT INTO check_sheet_dispatches (tenant_id, check_sheet_version_id, name, due_at, created_by)
    VALUES (demo_tenant, close_version, '閉店チェックの配布', now() + interval '7 days', store_manager)
    RETURNING id INTO close_dispatch;

    INSERT INTO check_sheet_runs (
        tenant_id, check_sheet_version_id, dispatch_id, name, status, started_at, created_by, target_org_value_id
    )
    VALUES (
        demo_tenant, close_version, close_dispatch, '閉店チェック（進行中）',
        'IN_PROGRESS', now(), store_manager, demo_store
    )
    RETURNING id INTO close_run;

    INSERT INTO check_sheet_run_groups (tenant_id, check_sheet_version_id, run_id, group_id, status)
    VALUES (demo_tenant, close_version, close_run, work_group, 'IN_PROGRESS')
    RETURNING id INTO active_work_group;

    INSERT INTO check_sheet_run_groups (tenant_id, check_sheet_version_id, run_id, group_id)
    VALUES (demo_tenant, close_version, close_run, review_group);

    INSERT INTO check_sheet_answers (tenant_id, check_sheet_version_id, run_group_id, question_id, answered_by, answer)
    VALUES (demo_tenant, close_version, active_work_group, lock_question, store_clerk, '施錠済み');
END;
$seed$;

-- 投入済みのデモにも、一覧と質問欄を試せる項目を追加する。
DO $sample_items$
DECLARE
    demo_tenant constant uuid := '6a4d3140-bd73-4fd7-afdd-c85021fc322a';
    close_version uuid;
BEGIN
    SELECT version.id INTO close_version
    FROM check_sheets AS sheet
    JOIN check_sheet_versions AS version ON version.check_sheet_id = sheet.id
    WHERE sheet.tenant_id = demo_tenant
      AND sheet.name = '閉店チェック'
      AND version.version_number = 1
    ORDER BY sheet.created_at, sheet.id
    LIMIT 1;

    IF close_version IS NULL THEN
        RETURN;
    END IF;

    INSERT INTO check_sheet_questions (tenant_id, check_sheet_version_id, node_type, question, display_order)
    VALUES
        (demo_tenant, close_version, 'SECTION', '店内確認', 2),
        (demo_tenant, close_version, 'SECTION', 'レジ締め', 3)
    ON CONFLICT ON CONSTRAINT check_sheet_questions_sibling_order_key DO NOTHING;

    INSERT INTO check_sheet_questions (
        tenant_id, check_sheet_version_id, parent_id, node_type, question, display_order, required, answer_type
    )
    SELECT demo_tenant, close_version, parent.id, item.node_type, item.question,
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
      ON parent.tenant_id = demo_tenant
      AND parent.check_sheet_version_id = close_version
      AND parent.parent_id IS NULL
      AND parent.node_type = 'SECTION'
      AND parent.question = item.section
    ON CONFLICT ON CONSTRAINT check_sheet_questions_sibling_order_key DO NOTHING;

    INSERT INTO check_sheet_questions (
        tenant_id, check_sheet_version_id, parent_id, node_type, question, display_order, required, answer_type
    )
    SELECT demo_tenant, close_version, parent.id, 'QUESTION', item.question, item.display_order, true, 'TEXT'
    FROM (VALUES
        ('裏口・搬入口', '裏口を施錠しましたか？', 1),
        ('裏口・搬入口', '搬入口のシャッターを閉めましたか？', 2),
        ('客席', 'テーブルと椅子を片付けましたか？', 1),
        ('客席', '忘れ物がないか確認しましたか？', 2)
    ) AS item(section, question, display_order)
    JOIN check_sheet_questions AS parent
      ON parent.tenant_id = demo_tenant
      AND parent.check_sheet_version_id = close_version
      AND parent.parent_id IS NOT NULL
      AND parent.node_type = 'SECTION'
      AND parent.question = item.section
    ON CONFLICT ON CONSTRAINT check_sheet_questions_sibling_order_key DO NOTHING;

    INSERT INTO check_sheet_question_options (
        tenant_id, check_sheet_version_id, question_id, label, display_order, comment_mode
    )
    SELECT demo_tenant, close_version, question.id, choice.label, choice.display_order, choice.comment_mode
    FROM check_sheet_questions AS question
    CROSS JOIN (VALUES
        ('施錠済み', 1, 'NONE'),
        ('未施錠', 2, 'REQUIRED'),
        ('対象外', 3, 'OPTIONAL')
    ) AS choice(label, display_order, comment_mode)
    WHERE question.tenant_id = demo_tenant
      AND question.check_sheet_version_id = close_version
      AND question.answer_type = 'SINGLE_CHOICE'
      AND question.question = '通用口を施錠しましたか？'
    ON CONFLICT ON CONSTRAINT check_sheet_question_options_order_key DO NOTHING;
END;
$sample_items$;
