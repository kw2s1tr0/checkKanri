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
    admin_group uuid;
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

    INSERT INTO check_sheet_versions (tenant_id, check_sheet_id, version_number)
    VALUES (demo_tenant, close_sheet, 1)
    RETURNING id INTO close_version;

    INSERT INTO check_sheet_groups (tenant_id, check_sheet_version_id, name, group_type, membership_type)
    VALUES (demo_tenant, close_version, '管理グループ', 'ADMIN', 'STATIC')
    RETURNING id INTO admin_group;

    INSERT INTO check_sheet_groups (
        tenant_id, check_sheet_version_id, name, group_type, membership_type, execution_order
    )
    VALUES (demo_tenant, close_version, '閉店作業', 'WORKFLOW', 'DYNAMIC', 1)
    RETURNING id INTO work_group;

    INSERT INTO check_sheet_groups (
        tenant_id, check_sheet_version_id, name, group_type, membership_type, execution_order
    )
    VALUES (demo_tenant, close_version, '店長確認', 'WORKFLOW', 'DYNAMIC', 2)
    RETURNING id INTO review_group;

    INSERT INTO check_sheet_group_members (tenant_id, group_id, user_id)
    VALUES (demo_tenant, admin_group, store_manager);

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
        tenant_id, check_sheet_version_id, parent_id, node_type, question, display_order, required
    )
    VALUES (demo_tenant, close_version, work_section, 'QUESTION', '入口を施錠しましたか？', 1, true)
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
