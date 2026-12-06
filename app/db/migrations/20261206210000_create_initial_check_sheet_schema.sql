-- migrate:up
CREATE TABLE tenants (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name varchar(255) NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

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

-- Business users can be imported before they have an OIDC identity.
-- Authentication identifiers are independent of employee codes.
-- Identity linking must be verified by the application.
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

-- Tenant-defined classifications, e.g. department, position, or store.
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

-- The application must prevent indirect cycles in the master hierarchy.
CREATE INDEX master_values_parent_idx
    ON master_values (tenant_id, master_definition_id, parent_id);

-- Multiple values per definition are allowed, for example concurrent posts.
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

-- Exactly one nonempty admin group must be created with each sheet by
-- the application in the same transaction. This index enforces at most one.
CREATE UNIQUE INDEX check_sheet_groups_admin_key
    ON check_sheet_groups (check_sheet_id)
    WHERE group_type = 'ADMIN';

CREATE UNIQUE INDEX check_sheet_groups_workflow_order_key
    ON check_sheet_groups (check_sheet_id, execution_order)
    WHERE group_type = 'WORKFLOW';

CREATE INDEX check_sheet_groups_sheet_idx
    ON check_sheet_groups (tenant_id, check_sheet_id);

-- STATIC groups select individual application users.
-- The application must enforce that members belong to STATIC groups.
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

-- DYNAMIC groups match tenant-defined master values.
-- All values in a condition are ANDed; multiple conditions are ORed.
-- The application must enforce DYNAMIC group type, active users, and at
-- least one value per condition in the same transaction. Empty conditions
-- must never match a user. Hierarchy matching is explicit, not implicit.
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
