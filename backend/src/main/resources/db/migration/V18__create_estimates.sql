-- Estimate aggregate (ROL-75, System Document: UC-02 Manage Billing).
-- The amounts are calculated by the Estimate class (BR-04) and stored, so an old estimate never changes.
CREATE TABLE estimate (
    id                          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_id                    BIGINT         NOT NULL REFERENCES customer_order (id),
    -- The Sales Representative who generated the estimate.
    prepared_by                 BIGINT         NOT NULL REFERENCES app_user (id),
    status                      VARCHAR(20)    NOT NULL DEFAULT 'DRAFT'
                                CHECK (status IN ('DRAFT', 'SENT', 'APPROVED', 'DECLINED')),
    embroidery_discount_percent NUMERIC(5, 2)  NOT NULL CHECK (embroidery_discount_percent BETWEEN 0 AND 100),
    subtotal                    NUMERIC(12, 2) NOT NULL CHECK (subtotal >= 0),
    product_discount_amount     NUMERIC(12, 2) NOT NULL CHECK (product_discount_amount >= 0),
    embroidery_discount_amount  NUMERIC(12, 2) NOT NULL CHECK (embroidery_discount_amount >= 0),
    subtotal_after_discounts    NUMERIC(12, 2) NOT NULL CHECK (subtotal_after_discounts >= 0),
    gst_amount                  NUMERIC(12, 2) NOT NULL CHECK (gst_amount >= 0),
    qst_amount                  NUMERIC(12, 2) NOT NULL CHECK (qst_amount >= 0),
    total_amount                NUMERIC(12, 2) NOT NULL CHECK (total_amount >= 0),
    created_at                  TIMESTAMPTZ    NOT NULL DEFAULT now()
);

CREATE INDEX estimate_order ON estimate (order_id);

-- An order has one open estimate at a time; once it is declined, a revised one can be made (BR-03).
CREATE UNIQUE INDEX estimate_one_open_per_order ON estimate (order_id) WHERE status IN ('DRAFT', 'SENT');

CREATE TABLE estimate_line (
    id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    estimate_id      BIGINT         NOT NULL REFERENCES estimate (id) ON DELETE CASCADE,
    line_type        VARCHAR(20)    NOT NULL CHECK (line_type IN ('PRODUCT', 'EMBROIDERY', 'CONVERSION_FEE')),
    description      VARCHAR(200)   NOT NULL CHECK (length(trim(description)) > 0),
    quantity         INTEGER        NOT NULL CHECK (quantity > 0),
    unit_price       NUMERIC(10, 2) NOT NULL CHECK (unit_price >= 0),
    -- The discount of this line when the estimate was made; products can have different ones.
    discount_percent NUMERIC(5, 2)  NOT NULL CHECK (discount_percent BETWEEN 0 AND 100),
    -- quantity x unit_price, before the discount.
    line_total       NUMERIC(12, 2) NOT NULL CHECK (line_total >= 0)
);

CREATE INDEX estimate_line_estimate ON estimate_line (estimate_id);
