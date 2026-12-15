-- ROL-29 (RM-ORD-04 Place order): a DRAFT becomes SUBMITTED, gets an order number (BR-17) and a submission date.
ALTER TABLE customer_order DROP CONSTRAINT customer_order_status_check;
ALTER TABLE customer_order ADD CONSTRAINT customer_order_status_check
    CHECK (status IN ('DRAFT', 'SUBMITTED', 'REVIEWED', 'APPROVED', 'IN_PRODUCTION', 'READY'));

-- ORD-<year>-<sequence>, for example ORD-2026-037. Unique, and set once when the order is placed.
ALTER TABLE customer_order ADD COLUMN order_number VARCHAR(20) UNIQUE;
ALTER TABLE customer_order ADD COLUMN submitted_at TIMESTAMPTZ;

-- The last order number given each year. The app takes the next one with a single
-- INSERT ... ON CONFLICT DO UPDATE ... RETURNING, which locks the year's row: two orders placed
-- at the same time wait for each other and never get the same number.
CREATE TABLE order_number_counter (
    year        INTEGER PRIMARY KEY,
    last_number INTEGER NOT NULL CHECK (last_number > 0)
);
