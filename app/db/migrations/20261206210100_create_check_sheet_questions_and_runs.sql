-- migrate:up
-- 実行時のグループが参照するキーに、チェックシート ID とグループ種別を含める。
ALTER TABLE check_sheet_groups
    ADD CONSTRAINT check_sheet_groups_sheet_id_type_key
    UNIQUE (tenant_id, check_sheet_id, id, group_type);

-- チェックシートを構成するセクションと質問を、表示順や必須設定とともに保存する。
-- セクションの下にはセクションや質問を配置できる。間接的な循環参照はアプリケーションで防ぐ。
-- 親を指定する場合は、同じチェックシート内のセクションに限る。
CREATE TABLE check_sheet_questions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    check_sheet_id uuid NOT NULL,
    parent_id uuid,
    parent_node_type varchar(32) GENERATED ALWAYS AS ('SECTION'::varchar(32)) STORED,
    node_type varchar(32) NOT NULL,
    question text NOT NULL,
    description text,
    display_order integer NOT NULL,
    required boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT check_sheet_questions_sheet_fk
        FOREIGN KEY (tenant_id, check_sheet_id)
        REFERENCES check_sheets (tenant_id, id) ON DELETE CASCADE,
    CONSTRAINT check_sheet_questions_sheet_id_type_key
        UNIQUE (tenant_id, check_sheet_id, id, node_type),
    CONSTRAINT check_sheet_questions_parent_fk
        FOREIGN KEY (tenant_id, check_sheet_id, parent_id, parent_node_type)
        REFERENCES check_sheet_questions (tenant_id, check_sheet_id, id, node_type),
    CONSTRAINT check_sheet_questions_node_type_check
        CHECK (node_type IN ('SECTION', 'QUESTION')),
    CONSTRAINT check_sheet_questions_section_required_check
        CHECK (node_type = 'QUESTION' OR NOT required),
    CONSTRAINT check_sheet_questions_parent_check
        CHECK (parent_id IS NULL OR parent_id <> id),
    CONSTRAINT check_sheet_questions_display_order_check
        CHECK (display_order > 0),
    -- 親を持たない項目同士でも表示順の重複を防ぐ。
    CONSTRAINT check_sheet_questions_sibling_order_key
        UNIQUE NULLS NOT DISTINCT (tenant_id, check_sheet_id, parent_id, display_order)
);


-- チェックシートの実行単位ごとに、実行名、進捗、開始・完了日時を保存する。
-- 既存の実行が参照している定義を変更する際は、アプリケーションで調整する。
CREATE TABLE check_sheet_runs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    check_sheet_id uuid NOT NULL,
    name varchar(255) NOT NULL,
    status varchar(32) NOT NULL DEFAULT 'DRAFT',
    started_at timestamptz,
    completed_at timestamptz,
    created_by uuid NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT check_sheet_runs_sheet_fk
        FOREIGN KEY (tenant_id, check_sheet_id)
        REFERENCES check_sheets (tenant_id, id),
    CONSTRAINT check_sheet_runs_creator_fk
        FOREIGN KEY (tenant_id, created_by)
        REFERENCES users (tenant_id, id),
    CONSTRAINT check_sheet_runs_sheet_id_key
        UNIQUE (tenant_id, check_sheet_id, id),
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

-- 実行ごとに、各ワークフローグループの進捗と完了者・完了日時を保存する。
-- 生成列 group_type により、参照先を同じチェックシート内のワークフローグループに限定する。
CREATE TABLE check_sheet_run_groups (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    check_sheet_id uuid NOT NULL,
    run_id uuid NOT NULL,
    group_id uuid NOT NULL,
    group_type varchar(32) GENERATED ALWAYS AS ('WORKFLOW'::varchar(32)) STORED,
    status varchar(32) NOT NULL DEFAULT 'PENDING',
    completed_by uuid,
    completed_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT check_sheet_run_groups_run_fk
        FOREIGN KEY (tenant_id, check_sheet_id, run_id)
        REFERENCES check_sheet_runs (tenant_id, check_sheet_id, id) ON DELETE CASCADE,
    CONSTRAINT check_sheet_run_groups_group_fk
        FOREIGN KEY (tenant_id, check_sheet_id, group_id, group_type)
        REFERENCES check_sheet_groups (tenant_id, check_sheet_id, id, group_type),
    CONSTRAINT check_sheet_run_groups_completed_by_fk
        FOREIGN KEY (tenant_id, completed_by)
        REFERENCES users (tenant_id, id),
    CONSTRAINT check_sheet_run_groups_sheet_id_key
        UNIQUE (tenant_id, check_sheet_id, id),
    CONSTRAINT check_sheet_run_groups_run_group_key
        UNIQUE (tenant_id, check_sheet_id, run_id, group_id),
    CONSTRAINT check_sheet_run_groups_status_check CHECK (
        (status IN ('PENDING', 'IN_PROGRESS') AND completed_by IS NULL AND completed_at IS NULL)
        OR (status = 'COMPLETED' AND completed_by IS NOT NULL AND completed_at IS NOT NULL)
    )
);

CREATE INDEX check_sheet_run_groups_group_idx
    ON check_sheet_run_groups (tenant_id, check_sheet_id, group_id);

CREATE INDEX check_sheet_run_groups_completed_by_idx
    ON check_sheet_run_groups (tenant_id, completed_by);

-- 各実行のワークフローグループごとに、質問への回答、得点、完了状態を保存する。
-- 同じ実行グループ内で、各質問への回答は1件までとする。
-- 生成列 question_node_type により、回答先を同じチェックシート内の質問に限定する。
CREATE TABLE check_sheet_answers (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    check_sheet_id uuid NOT NULL,
    run_group_id uuid NOT NULL,
    question_id uuid NOT NULL,
    question_node_type varchar(32) GENERATED ALWAYS AS ('QUESTION'::varchar(32)) STORED,
    answered_by uuid NOT NULL,
    answer text,
    score numeric,
    status varchar(32) NOT NULL DEFAULT 'DRAFT',
    completed_at timestamptz,
    completed_by uuid,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT check_sheet_answers_run_group_fk
        FOREIGN KEY (tenant_id, check_sheet_id, run_group_id)
        REFERENCES check_sheet_run_groups (tenant_id, check_sheet_id, id) ON DELETE CASCADE,
    CONSTRAINT check_sheet_answers_question_fk
        FOREIGN KEY (tenant_id, check_sheet_id, question_id, question_node_type)
        REFERENCES check_sheet_questions (tenant_id, check_sheet_id, id, node_type),
    CONSTRAINT check_sheet_answers_answered_by_fk
        FOREIGN KEY (tenant_id, answered_by)
        REFERENCES users (tenant_id, id),
    CONSTRAINT check_sheet_answers_completed_by_fk
        FOREIGN KEY (tenant_id, completed_by)
        REFERENCES users (tenant_id, id),
    CONSTRAINT check_sheet_answers_run_group_question_key
        UNIQUE (tenant_id, check_sheet_id, run_group_id, question_id),
    CONSTRAINT check_sheet_answers_status_check CHECK (
        (status = 'DRAFT' AND completed_at IS NULL AND completed_by IS NULL)
        OR (status = 'COMPLETED' AND completed_at IS NOT NULL AND completed_by IS NOT NULL)
    )
);

CREATE INDEX check_sheet_answers_question_idx
    ON check_sheet_answers (tenant_id, check_sheet_id, question_id);

CREATE INDEX check_sheet_answers_answered_by_idx
    ON check_sheet_answers (tenant_id, answered_by);

CREATE INDEX check_sheet_answers_completed_by_idx
    ON check_sheet_answers (tenant_id, completed_by);

-- 必須質問への回答、グループメンバーの権限、ワークフローの進行順、実行全体の完了は
-- アプリケーションがトランザクション内で検証する。
-- 定義のバージョン管理とメンバー構成のスナップショットは、このマイグレーションの対象外。

-- migrate:down
-- グループ定義のキーを削除する前に、そのキーに依存するテーブルを削除する。
DROP TABLE check_sheet_answers;
DROP TABLE check_sheet_run_groups;
DROP TABLE check_sheet_runs;
DROP TABLE check_sheet_questions;

ALTER TABLE check_sheet_groups
    DROP CONSTRAINT check_sheet_groups_sheet_id_type_key;
