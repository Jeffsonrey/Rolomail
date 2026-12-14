ALTER TABLE customer_order DROP CONSTRAINT customer_order_status_check;
ALTER TABLE customer_order ADD CONSTRAINT customer_order_status_check
    CHECK (status IN ('DRAFT', 'REVIEWED', 'READY'));

CREATE TABLE embroidery_job_status_history (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    job_id BIGINT NOT NULL REFERENCES embroidery_job(id),
    previous_status VARCHAR(20) NOT NULL,
    new_status VARCHAR(20) NOT NULL,
    note VARCHAR(500),
    changed_by TEXT NOT NULL,
    changed_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    CHECK ((previous_status = 'PENDING' AND new_status IN ('IN_PROGRESS', 'COMPLETED'))
        OR (previous_status = 'IN_PROGRESS' AND new_status = 'COMPLETED'))
);
CREATE INDEX embroidery_history_job ON embroidery_job_status_history(job_id, id);
