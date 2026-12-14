ALTER TABLE customer_order DROP CONSTRAINT customer_order_status_check;
ALTER TABLE customer_order ADD CONSTRAINT customer_order_status_check
    CHECK (status IN ('DRAFT', 'REVIEWED', 'APPROVED', 'IN_PRODUCTION', 'READY'));

CREATE TABLE embroidery_job_status_history (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    job_id BIGINT NOT NULL REFERENCES embroidery_job(id),
    previous_status VARCHAR(20) NOT NULL,
    new_status VARCHAR(20) NOT NULL,
    note TEXT CONSTRAINT embroidery_note_length CHECK (char_length(note) <= 300),
    changed_by TEXT NOT NULL,
    employee_name VARCHAR(100),
    changed_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    CHECK ((previous_status = 'PENDING' AND new_status IN ('IN_PROGRESS', 'COMPLETED'))
        OR (previous_status = 'IN_PROGRESS' AND new_status = 'COMPLETED'))
);
CREATE INDEX embroidery_history_job ON embroidery_job_status_history(job_id, id);

ALTER TABLE embroidery_job
    ADD COLUMN dst_filename VARCHAR(160),
    ADD COLUMN dst_content BYTEA,
    ADD COLUMN dst_source VARCHAR(12) CHECK (dst_source IN ('CLIENT', 'SALES', 'DEMO')),
    ADD CONSTRAINT dst_complete CHECK (
        (dst_filename IS NULL AND dst_content IS NULL AND dst_source IS NULL)
        OR (dst_filename IS NOT NULL AND dst_filename ~* '^[a-z0-9._-]+\.dst$'
            AND dst_content IS NOT NULL AND octet_length(dst_content) > 0 AND dst_source IS NOT NULL)
    );
