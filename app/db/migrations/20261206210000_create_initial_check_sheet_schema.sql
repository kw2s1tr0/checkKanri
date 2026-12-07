-- migrate:up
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

-- チェックシートの管理グループとワークフローグループを定義する。
-- 管理グループのメンバーは固定方式で指定し、ワークフローグループは実行順に処理する。
CREATE TABLE check_sheet_groups (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    check_sheet_id uuid NOT NULL,
    name varchar(255) NOT NULL,
    group_type varchar(32) NOT NULL,
    membership_type varchar(32) NOT NULL,
    execution_order integer,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT check_sheet_groups_sheet_fk
        FOREIGN KEY (tenant_id, check_sheet_id)
        REFERENCES check_sheets (tenant_id, id) ON DELETE CASCADE,
    CONSTRAINT check_sheet_groups_tenant_id_id_key UNIQUE (tenant_id, id),
    CONSTRAINT check_sheet_groups_membership_type_check
        CHECK (membership_type IN ('STATIC', 'DYNAMIC')),
    CONSTRAINT check_sheet_groups_type_order_check CHECK (
        (group_type = 'ADMIN' AND membership_type = 'STATIC' AND execution_order IS NULL)
        OR
        (group_type = 'WORKFLOW' AND execution_order IS NOT NULL AND execution_order > 0)
    )
);

-- チェックシート作成時に、メンバーがいる管理グループを同じトランザクションで1つ作成する。
-- この一意インデックスは、シートごとの管理グループを最大1つに制限する。
CREATE UNIQUE INDEX check_sheet_groups_admin_key
    ON check_sheet_groups (check_sheet_id)
    WHERE group_type = 'ADMIN';

CREATE UNIQUE INDEX check_sheet_groups_workflow_order_key
    ON check_sheet_groups (check_sheet_id, execution_order)
    WHERE group_type = 'WORKFLOW';

CREATE INDEX check_sheet_groups_sheet_idx
    ON check_sheet_groups (tenant_id, check_sheet_id);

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

-- migrate:down
-- 外部キーで参照する側のテーブルから先に削除する。
DROP TABLE check_sheet_group_condition_values;
DROP TABLE check_sheet_group_conditions;
DROP TABLE check_sheet_group_members;
DROP TABLE check_sheet_groups;
DROP TABLE check_sheets;
DROP TABLE user_master_values;
DROP TABLE master_values;
DROP TABLE master_definitions;
DROP TABLE user_identities;
DROP TABLE users;
DROP TABLE tenants;
