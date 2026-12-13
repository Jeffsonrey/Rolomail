-- ROL-75: a Sales Representative generates the estimate of a REVIEWED order (BR-03).
-- Moving an order to REVIEWED comes with ROL-32; SUBMITTED comes with ROL-29.
ALTER TABLE customer_order DROP CONSTRAINT customer_order_status_check;

ALTER TABLE customer_order
    ADD CONSTRAINT customer_order_status_check CHECK (status IN ('DRAFT', 'REVIEWED'));
