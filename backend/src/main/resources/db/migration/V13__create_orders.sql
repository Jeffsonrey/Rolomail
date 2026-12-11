-- Order aggregate (ROL-26, System Document: UC-17 Place Order with UC-04 Set Needs).
-- An order starts as a DRAFT (the needs sheet) and belongs to one company (the client of UC-01).
-- "order" is a reserved word in SQL, so the table is customer_order.
CREATE TABLE customer_order (
    id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    client_id        BIGINT      NOT NULL REFERENCES client (id),
    -- Only DRAFT for now; the next ordering tickets add their statuses in a new migration.
    status           VARCHAR(20) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT')),
    -- The store where the client picks up the order, chosen when the order is placed (UC-17).
    pick_up_store_id BIGINT REFERENCES store (id),
    -- The Business Client account that started the draft.
    created_by       BIGINT      NOT NULL REFERENCES app_user (id),
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX customer_order_client ON customer_order (client_id);

-- One line of the needs sheet (NeedItem): a product, a size and how many.
CREATE TABLE order_item (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_id   BIGINT      NOT NULL REFERENCES customer_order (id) ON DELETE CASCADE,
    product_id BIGINT      NOT NULL REFERENCES product (id),
    size       VARCHAR(40) NOT NULL CHECK (length(trim(size)) > 0),
    quantity   INTEGER     NOT NULL CHECK (quantity > 0)
);

CREATE INDEX order_item_order ON order_item (order_id);
