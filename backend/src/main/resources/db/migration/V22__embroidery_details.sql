ALTER TABLE customer_order DROP CONSTRAINT customer_order_status_check;
ALTER TABLE customer_order
    ADD CONSTRAINT customer_order_status_check CHECK (status IN ('DRAFT','REVIEWED','APPROVED','IN_PRODUCTION','READY')),
    ADD COLUMN sales_rep_id BIGINT REFERENCES app_user(id),
    ADD COLUMN needs_sheet_ref VARCHAR(64);

ALTER TABLE order_item ADD COLUMN colour VARCHAR(80);
ALTER TABLE embroidery_job
    ADD COLUMN dst_filename VARCHAR(160),
    ADD COLUMN dst_content BYTEA,
    ADD COLUMN dst_source VARCHAR(12) CHECK (dst_source IN ('CLIENT', 'SALES', 'DEMO')),
    ADD CONSTRAINT dst_complete CHECK (
        (dst_filename IS NULL AND dst_content IS NULL AND dst_source IS NULL)
        OR (dst_filename IS NOT NULL AND dst_filename ~* '^[a-z0-9._-]+\.dst$'
            AND dst_content IS NOT NULL AND octet_length(dst_content) > 0 AND dst_source IS NOT NULL)
    );
ALTER TABLE embroidery_job_status_history ADD COLUMN employee_name VARCHAR(100);
