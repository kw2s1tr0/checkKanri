-- migrate:up
-- 開発用DBを空の状態から作成する統合スキーマ。

-- テナント・社員・マスタ

-- ユーザーやチェックシートを管理する単位となるテナントを保存する。
CREATE TABLE tenants (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name varchar(255) NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- テナントに所属する業務ユーザーのプロフィール、権限、有効状態を保存する。
-- tenant_id を複合キーに含め、外部キーでテナントをまたぐ参照を防ぐ。
CREATE TABLE users (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES tenants (id),
    name varchar(255) NOT NULL,
    role varchar(32) NOT NULL DEFAULT 'MEMBER',
    employee_code text,
    email text,
    active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT users_role_check CHECK (role IN ('ADMIN', 'MEMBER')),
    CONSTRAINT users_tenant_id_id_key UNIQUE (tenant_id, id),
    CONSTRAINT users_tenant_employee_code_key UNIQUE (tenant_id, employee_code),
    CONSTRAINT users_employee_code_nonempty_check
        CHECK (employee_code IS NULL OR btrim(employee_code) <> '')
);

-- 業務ユーザーと OIDC の認証 ID（発行者とサブジェクト）を紐づける。
-- 業務ユーザーは OIDC の認証 ID を持つ前にインポートできる。
-- 認証 ID は社員コードとは独立して管理する。
-- 紐づけの妥当性はアプリケーションで検証する。
CREATE TABLE user_identities (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    issuer text NOT NULL,
    subject varchar(255) NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT user_identities_issuer_subject_key UNIQUE (issuer, subject)
);

CREATE INDEX user_identities_user_id_idx ON user_identities (user_id);

-- 部署、役職、店舗など、テナントが使用する分類の種類を定義する。
CREATE TABLE master_definitions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES tenants (id),
    code text NOT NULL CHECK (btrim(code) <> ''),
    name varchar(255) NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT master_definitions_tenant_id_id_key UNIQUE (tenant_id, id),
    CONSTRAINT master_definitions_tenant_code_key UNIQUE (tenant_id, code)
);

-- 各マスタ定義に属する具体的な値を保存する。例えば、部署マスタの「営業部」など。
-- 親子のマスタ値は、同じテナントとマスタ定義に属する。
CREATE TABLE master_values (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    master_definition_id uuid NOT NULL,
    code text NOT NULL CHECK (btrim(code) <> ''),
    name varchar(255) NOT NULL,
    parent_id uuid,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT master_values_definition_fk
        FOREIGN KEY (tenant_id, master_definition_id)
        REFERENCES master_definitions (tenant_id, id),
    CONSTRAINT master_values_tenant_id_id_key UNIQUE (tenant_id, id),
    CONSTRAINT master_values_definition_id_id_key
        UNIQUE (tenant_id, master_definition_id, id),
    CONSTRAINT master_values_definition_code_key
        UNIQUE (tenant_id, master_definition_id, code),
    CONSTRAINT master_values_parent_fk
        FOREIGN KEY (tenant_id, master_definition_id, parent_id)
        REFERENCES master_values (tenant_id, master_definition_id, id),
    CONSTRAINT master_values_parent_check CHECK (parent_id IS NULL OR parent_id <> id)
);

-- マスタ階層の間接的な循環参照はアプリケーションで防ぐ。
CREATE INDEX master_values_parent_idx
    ON master_values (tenant_id, master_definition_id, parent_id);

-- 業務ユーザーに割り当てたマスタ値を保存する。
-- 兼務などに対応するため、同じマスタ定義の値を複数割り当てられる。
CREATE TABLE user_master_values (
    tenant_id uuid NOT NULL,
    user_id uuid NOT NULL,
    master_value_id uuid NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, master_value_id),
    CONSTRAINT user_master_values_user_fk
        FOREIGN KEY (tenant_id, user_id)
        REFERENCES users (tenant_id, id) ON DELETE CASCADE,
    CONSTRAINT user_master_values_value_fk
        FOREIGN KEY (tenant_id, master_value_id)
        REFERENCES master_values (tenant_id, id)
);

CREATE INDEX user_master_values_value_idx
    ON user_master_values (tenant_id, master_value_id, user_id);

-- チェックシートと版

-- テナントごとに再利用できるチェックシートの定義。
CREATE TABLE check_sheets (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES tenants (id),
    name varchar(255) NOT NULL,
    description text,
    created_by uuid NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT check_sheets_tenant_id_id_key UNIQUE (tenant_id, id),
    CONSTRAINT check_sheets_creator_fk
        FOREIGN KEY (tenant_id, created_by) REFERENCES users (tenant_id, id)
);

CREATE INDEX check_sheets_creator_idx ON check_sheets (tenant_id, created_by);

-- チェックシート本体を管理する業務ユーザーを個別に指定する。
-- チェックシートの作成時には、アプリケーションが同じトランザクションで管理者を登録する。
CREATE TABLE check_sheet_admins (
    tenant_id uuid NOT NULL,
    check_sheet_id uuid NOT NULL,
    user_id uuid NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (check_sheet_id, user_id),
    CONSTRAINT check_sheet_admins_sheet_fk
        FOREIGN KEY (tenant_id, check_sheet_id)
        REFERENCES check_sheets (tenant_id, id) ON DELETE CASCADE,
    CONSTRAINT check_sheet_admins_user_fk
        FOREIGN KEY (tenant_id, user_id) REFERENCES users (tenant_id, id)
);

CREATE INDEX check_sheet_admins_user_idx
    ON check_sheet_admins (tenant_id, user_id);

CREATE TABLE check_sheet_versions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    check_sheet_id uuid NOT NULL,
    version_number integer NOT NULL CHECK (version_number > 0),
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT check_sheet_versions_sheet_fk
        FOREIGN KEY (tenant_id, check_sheet_id)
        REFERENCES check_sheets (tenant_id, id) ON DELETE CASCADE,
    CONSTRAINT check_sheet_versions_tenant_id_id_key UNIQUE (tenant_id, id),
    CONSTRAINT check_sheet_versions_sheet_number_key
        UNIQUE (tenant_id, check_sheet_id, version_number)
);

-- 版ごとの担当グループと条件

-- 版ごとに作業・確認の担当グループを定義し、実行順に処理する。
CREATE TABLE check_sheet_groups (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    check_sheet_version_id uuid NOT NULL,
    name varchar(255) NOT NULL,
    membership_type varchar(32) NOT NULL,
    execution_order integer NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT check_sheet_groups_version_fk
        FOREIGN KEY (tenant_id, check_sheet_version_id)
        REFERENCES check_sheet_versions (tenant_id, id) ON DELETE CASCADE,
    CONSTRAINT check_sheet_groups_tenant_id_id_key UNIQUE (tenant_id, id),
    CONSTRAINT check_sheet_groups_version_id_key
        UNIQUE (tenant_id, check_sheet_version_id, id),
    CONSTRAINT check_sheet_groups_membership_type_check
        CHECK (membership_type IN ('STATIC', 'DYNAMIC')),
    CONSTRAINT check_sheet_groups_order_check CHECK (execution_order > 0)
);

CREATE UNIQUE INDEX check_sheet_groups_workflow_order_key
    ON check_sheet_groups (check_sheet_version_id, execution_order);

CREATE INDEX check_sheet_groups_sheet_idx
    ON check_sheet_groups (tenant_id, check_sheet_version_id);

-- 固定方式（STATIC）のグループに個別指定された業務ユーザーを紐づける。
-- 登録先が固定方式のグループであることはアプリケーションで検証する。
CREATE TABLE check_sheet_group_members (
    tenant_id uuid NOT NULL,
    group_id uuid NOT NULL,
    user_id uuid NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (group_id, user_id),
    CONSTRAINT check_sheet_group_members_group_fk
        FOREIGN KEY (tenant_id, group_id)
        REFERENCES check_sheet_groups (tenant_id, id) ON DELETE CASCADE,
    CONSTRAINT check_sheet_group_members_user_fk
        FOREIGN KEY (tenant_id, user_id) REFERENCES users (tenant_id, id)
);

CREATE INDEX check_sheet_group_members_user_idx
    ON check_sheet_group_members (tenant_id, user_id);

-- 動的方式（DYNAMIC）のグループで、テナントのマスタ値を使ったメンバー選定条件を保存する。
-- 同一条件内のマスタ値は AND、複数の条件は OR で評価する。
-- グループが動的方式であること、対象ユーザーが有効であること、各条件に値が1つ以上あることを
-- アプリケーションが同じトランザクションで検証する。
-- 値が空の条件はどのユーザーにも一致させない。階層を使った照合には対象の明示を要する。
CREATE TABLE check_sheet_group_conditions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    group_id uuid NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT check_sheet_group_conditions_group_fk
        FOREIGN KEY (tenant_id, group_id)
        REFERENCES check_sheet_groups (tenant_id, id) ON DELETE CASCADE,
    CONSTRAINT check_sheet_group_conditions_tenant_id_id_key
        UNIQUE (tenant_id, id)
);

CREATE INDEX check_sheet_group_conditions_group_idx
    ON check_sheet_group_conditions (tenant_id, group_id);

-- 動的グループの各条件に含めるマスタ値を紐づける。
CREATE TABLE check_sheet_group_condition_values (
    tenant_id uuid NOT NULL,
    condition_id uuid NOT NULL,
    master_value_id uuid NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (condition_id, master_value_id),
    CONSTRAINT check_sheet_group_condition_values_condition_fk
        FOREIGN KEY (tenant_id, condition_id)
        REFERENCES check_sheet_group_conditions (tenant_id, id) ON DELETE CASCADE,
    CONSTRAINT check_sheet_group_condition_values_value_fk
        FOREIGN KEY (tenant_id, master_value_id)
        REFERENCES master_values (tenant_id, id)
);

CREATE INDEX check_sheet_group_condition_values_value_idx
    ON check_sheet_group_condition_values (tenant_id, master_value_id);

-- 親の実行対象を起点にした照合条件。固定値と同じ条件内では AND で評価する。
CREATE TABLE check_sheet_group_condition_references (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    condition_id uuid NOT NULL,
    source_type text NOT NULL,
    master_definition_id uuid,
    ancestor_depth integer,
    CONSTRAINT check_sheet_condition_references_condition_fk
        FOREIGN KEY (tenant_id, condition_id)
        REFERENCES check_sheet_group_conditions (tenant_id, id) ON DELETE CASCADE,
    CONSTRAINT check_sheet_condition_references_master_fk
        FOREIGN KEY (tenant_id, master_definition_id)
        REFERENCES master_definitions (tenant_id, id),
    CONSTRAINT check_sheet_condition_references_source_check CHECK (
        (source_type IN ('TARGET_USER', 'TARGET_ORG')
            AND master_definition_id IS NULL AND ancestor_depth IS NULL)
        OR (source_type = 'TARGET_USER_MEMBERSHIP'
            AND master_definition_id IS NOT NULL AND ancestor_depth IS NULL)
        OR (source_type = 'TARGET_ORG_ANCESTOR'
            AND master_definition_id IS NULL AND ancestor_depth IS NOT NULL AND ancestor_depth > 0)
    ),
    CONSTRAINT check_sheet_condition_references_source_key
        UNIQUE NULLS NOT DISTINCT (tenant_id, condition_id, source_type, master_definition_id, ancestor_depth)
);

-- 設問・実行・回答

-- チェックシートを構成するセクションと質問を、表示順や必須設定とともに保存する。
-- セクションの下にはセクションや質問を配置できる。間接的な循環参照はアプリケーションで防ぐ。
-- 親を指定する場合は、同じ版内のセクションに限る。
CREATE TABLE check_sheet_questions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    check_sheet_version_id uuid NOT NULL,
    parent_id uuid,
    parent_node_type varchar(32) GENERATED ALWAYS AS ('SECTION'::varchar(32)) STORED,
    node_type varchar(32) NOT NULL,
    answer_type varchar(32),
    question text NOT NULL,
    description text,
    display_order integer NOT NULL,
    required boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT check_sheet_questions_version_fk
        FOREIGN KEY (tenant_id, check_sheet_version_id)
        REFERENCES check_sheet_versions (tenant_id, id) ON DELETE CASCADE,
    CONSTRAINT check_sheet_questions_sheet_id_type_key
        UNIQUE (tenant_id, check_sheet_version_id, id, node_type),
    CONSTRAINT check_sheet_questions_answer_type_key
        UNIQUE (tenant_id, check_sheet_version_id, id, answer_type),
    CONSTRAINT check_sheet_questions_parent_fk
        FOREIGN KEY (tenant_id, check_sheet_version_id, parent_id, parent_node_type)
        REFERENCES check_sheet_questions (tenant_id, check_sheet_version_id, id, node_type),
    CONSTRAINT check_sheet_questions_node_type_check
        CHECK (node_type IN ('SECTION', 'QUESTION')),
    CONSTRAINT check_sheet_questions_answer_type_check CHECK (
        (node_type = 'SECTION' AND answer_type IS NULL)
        OR (node_type = 'QUESTION' AND answer_type IS NOT NULL AND answer_type IN ('TEXT', 'SINGLE_CHOICE'))
    ),
    CONSTRAINT check_sheet_questions_section_required_check
        CHECK (node_type = 'QUESTION' OR NOT required),
    CONSTRAINT check_sheet_questions_parent_check
        CHECK (parent_id IS NULL OR parent_id <> id),
    CONSTRAINT check_sheet_questions_display_order_check
        CHECK (display_order > 0),
    -- 親を持たない項目同士でも表示順の重複を防ぐ。
    CONSTRAINT check_sheet_questions_sibling_order_key
        UNIQUE NULLS NOT DISTINCT (tenant_id, check_sheet_version_id, parent_id, display_order)
);

-- 単一選択式の質問に属する選択肢と、補足欄の設定を保存する。
CREATE TABLE check_sheet_question_options (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    check_sheet_version_id uuid NOT NULL,
    question_id uuid NOT NULL,
    question_answer_type varchar(32) GENERATED ALWAYS AS ('SINGLE_CHOICE'::varchar(32)) STORED,
    label text NOT NULL CHECK (btrim(label) <> ''),
    display_order integer NOT NULL CHECK (display_order > 0),
    comment_mode varchar(16) NOT NULL DEFAULT 'NONE' CHECK (comment_mode IN ('NONE', 'OPTIONAL', 'REQUIRED')),
    CONSTRAINT check_sheet_question_options_question_fk
        FOREIGN KEY (tenant_id, check_sheet_version_id, question_id, question_answer_type)
        REFERENCES check_sheet_questions (tenant_id, check_sheet_version_id, id, answer_type) ON DELETE CASCADE,
    CONSTRAINT check_sheet_question_options_question_id_key
        UNIQUE (tenant_id, check_sheet_version_id, question_id, id),
    CONSTRAINT check_sheet_question_options_order_key
        UNIQUE (tenant_id, check_sheet_version_id, question_id, display_order)
);


-- 1回の配布で使う版と、配下の実行に共通の締切を保存する。
-- たとえば全店舗への配布は1件、実行は店舗ごとに1件作成する。締切未設定の場合、due_at は NULL。
CREATE TABLE check_sheet_dispatches (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    check_sheet_version_id uuid NOT NULL,
    name varchar(255) NOT NULL,
    due_at timestamptz,
    created_by uuid NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT check_sheet_dispatches_version_fk
        FOREIGN KEY (tenant_id, check_sheet_version_id)
        REFERENCES check_sheet_versions (tenant_id, id),
    CONSTRAINT check_sheet_dispatches_creator_fk
        FOREIGN KEY (tenant_id, created_by) REFERENCES users (tenant_id, id),
    CONSTRAINT check_sheet_dispatches_version_id_key
        UNIQUE (tenant_id, check_sheet_version_id, id)
);

-- 対象ごとの実行名、進捗、開始・完了日時を保存する。
-- 各実行は配布と同じ版を使い、同じ配布内では対象ユーザー・組織ごとに1件まで作成できる。
-- 実行で使われた版の編集可否はアプリケーションで検証する。
CREATE TABLE check_sheet_runs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    check_sheet_version_id uuid NOT NULL,
    dispatch_id uuid NOT NULL,
    name varchar(255) NOT NULL,
    status varchar(32) NOT NULL DEFAULT 'DRAFT',
    started_at timestamptz,
    completed_at timestamptz,
    created_by uuid NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    target_user_id uuid,
    target_org_value_id uuid,
    CONSTRAINT check_sheet_runs_dispatch_fk
        FOREIGN KEY (tenant_id, check_sheet_version_id, dispatch_id)
        REFERENCES check_sheet_dispatches (tenant_id, check_sheet_version_id, id),
    CONSTRAINT check_sheet_runs_creator_fk
        FOREIGN KEY (tenant_id, created_by)
        REFERENCES users (tenant_id, id),
    CONSTRAINT check_sheet_runs_sheet_id_key
        UNIQUE (tenant_id, check_sheet_version_id, id),
    CONSTRAINT check_sheet_runs_target_user_fk
        FOREIGN KEY (tenant_id, target_user_id) REFERENCES users (tenant_id, id),
    CONSTRAINT check_sheet_runs_target_org_fk
        FOREIGN KEY (tenant_id, target_org_value_id) REFERENCES master_values (tenant_id, id),
    CONSTRAINT check_sheet_runs_target_check
        CHECK (num_nonnulls(target_user_id, target_org_value_id) <= 1),
    CONSTRAINT check_sheet_runs_dispatch_user_key UNIQUE (tenant_id, dispatch_id, target_user_id),
    CONSTRAINT check_sheet_runs_dispatch_org_key UNIQUE (tenant_id, dispatch_id, target_org_value_id),
    CONSTRAINT check_sheet_runs_status_check CHECK (
        (status = 'DRAFT' AND started_at IS NULL AND completed_at IS NULL)
        OR (status = 'IN_PROGRESS' AND started_at IS NOT NULL AND completed_at IS NULL)
        OR (status = 'COMPLETED' AND started_at IS NOT NULL AND completed_at IS NOT NULL)
    ),
    CONSTRAINT check_sheet_runs_completed_at_check
        CHECK (completed_at IS NULL OR completed_at >= started_at)
);

CREATE INDEX check_sheet_runs_creator_idx
    ON check_sheet_runs (tenant_id, created_by);

CREATE INDEX check_sheet_runs_target_user_idx
    ON check_sheet_runs (tenant_id, target_user_id) WHERE target_user_id IS NOT NULL;

CREATE INDEX check_sheet_runs_target_org_idx
    ON check_sheet_runs (tenant_id, target_org_value_id) WHERE target_org_value_id IS NOT NULL;

-- 実行ごとに、各ワークフローグループの進捗と完了者・完了日時を保存する。
-- 参照先は同じ版内のワークフローグループに限る。
CREATE TABLE check_sheet_run_groups (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    check_sheet_version_id uuid NOT NULL,
    run_id uuid NOT NULL,
    group_id uuid NOT NULL,
    status varchar(32) NOT NULL DEFAULT 'PENDING',
    completed_by uuid,
    completed_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT check_sheet_run_groups_run_fk
        FOREIGN KEY (tenant_id, check_sheet_version_id, run_id)
        REFERENCES check_sheet_runs (tenant_id, check_sheet_version_id, id) ON DELETE CASCADE,
    CONSTRAINT check_sheet_run_groups_group_fk
        FOREIGN KEY (tenant_id, check_sheet_version_id, group_id)
        REFERENCES check_sheet_groups (tenant_id, check_sheet_version_id, id),
    CONSTRAINT check_sheet_run_groups_completed_by_fk
        FOREIGN KEY (tenant_id, completed_by)
        REFERENCES users (tenant_id, id),
    CONSTRAINT check_sheet_run_groups_sheet_id_key
        UNIQUE (tenant_id, check_sheet_version_id, id),
    CONSTRAINT check_sheet_run_groups_run_group_key
        UNIQUE (tenant_id, check_sheet_version_id, run_id, group_id),
    CONSTRAINT check_sheet_run_groups_status_check CHECK (
        (status IN ('PENDING', 'IN_PROGRESS') AND completed_by IS NULL AND completed_at IS NULL)
        OR (status = 'COMPLETED' AND completed_by IS NOT NULL AND completed_at IS NOT NULL)
    )
);

CREATE INDEX check_sheet_run_groups_group_idx
    ON check_sheet_run_groups (tenant_id, check_sheet_version_id, group_id);

CREATE INDEX check_sheet_run_groups_completed_by_idx
    ON check_sheet_run_groups (tenant_id, completed_by);

-- 各実行のワークフローグループごとに、質問への回答、得点、完了状態を保存する。
-- 同じ実行グループ内で、各質問への回答は1件までとする。
-- 生成列 question_node_type により、回答先を同じ版内の質問に限定する。
-- answer には自由記述の回答、または選択肢の補足を保存する。
-- 選択の必須条件と補足欄の条件は、回答の保存・完了時にアプリケーションが検証する。
CREATE TABLE check_sheet_answers (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    check_sheet_version_id uuid NOT NULL,
    run_group_id uuid NOT NULL,
    question_id uuid NOT NULL,
    question_node_type varchar(32) GENERATED ALWAYS AS ('QUESTION'::varchar(32)) STORED,
    selected_option_id uuid,
    answered_by uuid NOT NULL,
    answer text,
    score numeric,
    status varchar(32) NOT NULL DEFAULT 'DRAFT',
    completed_at timestamptz,
    completed_by uuid,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT check_sheet_answers_run_group_fk
        FOREIGN KEY (tenant_id, check_sheet_version_id, run_group_id)
        REFERENCES check_sheet_run_groups (tenant_id, check_sheet_version_id, id) ON DELETE CASCADE,
    CONSTRAINT check_sheet_answers_question_fk
        FOREIGN KEY (tenant_id, check_sheet_version_id, question_id, question_node_type)
        REFERENCES check_sheet_questions (tenant_id, check_sheet_version_id, id, node_type),
    CONSTRAINT check_sheet_answers_selected_option_fk
        FOREIGN KEY (tenant_id, check_sheet_version_id, question_id, selected_option_id)
        REFERENCES check_sheet_question_options (tenant_id, check_sheet_version_id, question_id, id),
    CONSTRAINT check_sheet_answers_answered_by_fk
        FOREIGN KEY (tenant_id, answered_by)
        REFERENCES users (tenant_id, id),
    CONSTRAINT check_sheet_answers_completed_by_fk
        FOREIGN KEY (tenant_id, completed_by)
        REFERENCES users (tenant_id, id),
    CONSTRAINT check_sheet_answers_run_group_question_key
        UNIQUE (tenant_id, check_sheet_version_id, run_group_id, question_id),
    CONSTRAINT check_sheet_answers_status_check CHECK (
        (status = 'DRAFT' AND completed_at IS NULL AND completed_by IS NULL)
        OR (status = 'COMPLETED' AND completed_at IS NOT NULL AND completed_by IS NOT NULL)
    )
);

CREATE INDEX check_sheet_answers_question_idx
    ON check_sheet_answers (tenant_id, check_sheet_version_id, question_id);

CREATE INDEX check_sheet_answers_answered_by_idx
    ON check_sheet_answers (tenant_id, answered_by);

CREATE INDEX check_sheet_answers_completed_by_idx
    ON check_sheet_answers (tenant_id, completed_by);

-- 必須質問への回答、グループメンバーの権限、ワークフローの進行順、実行全体の完了は
-- アプリケーションがトランザクション内で検証する。
-- 担当候補の判定と回答・完了時の操作権限はアプリケーションで検証する。

-- migrate:down
-- 外部キーで参照する側から削除する。アプリ用テーブルとそのデータが削除される。
DROP TABLE check_sheet_answers;
DROP TABLE check_sheet_run_groups;
DROP TABLE check_sheet_runs;
DROP TABLE check_sheet_dispatches;
DROP TABLE check_sheet_question_options;
DROP TABLE check_sheet_questions;
DROP TABLE check_sheet_group_condition_references;
DROP TABLE check_sheet_group_condition_values;
DROP TABLE check_sheet_group_conditions;
DROP TABLE check_sheet_group_members;
DROP TABLE check_sheet_groups;
DROP TABLE check_sheet_versions;
DROP TABLE check_sheet_admins;
DROP TABLE check_sheets;
DROP TABLE user_master_values;
DROP TABLE master_values;
DROP TABLE master_definitions;
DROP TABLE user_identities;
DROP TABLE users;
DROP TABLE tenants;
