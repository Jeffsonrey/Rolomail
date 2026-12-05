-- Audit log (ROL-15, BR-15): every sensitive change is recorded with who did it and when.
-- V8 leaves V6 and V7 to the open product variants (#5) and clients (#6) pull requests.
-- Rows are never updated or deleted. The actor is copied (id and email) instead of a foreign key,
-- so the history stays readable even if the account that made the change is removed later.
CREATE TABLE audit_log (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    occurred_at TIMESTAMPTZ  NOT NULL DEFAULT now(),
    actor_id    BIGINT       NOT NULL,
    actor_email VARCHAR(254) NOT NULL,
    -- What happened, for example ACCOUNT_CREATED.
    action      VARCHAR(50)  NOT NULL,
    -- What it happened to, for example ACCOUNT 42.
    target_type VARCHAR(50)  NOT NULL,
    target_id   BIGINT       NOT NULL,
    details     VARCHAR(500)
);

CREATE INDEX audit_log_target ON audit_log (target_type, target_id);
