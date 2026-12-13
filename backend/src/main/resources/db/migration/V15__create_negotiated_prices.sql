CREATE TABLE negotiated_price (
    client_id  BIGINT NOT NULL REFERENCES client (id) ON DELETE CASCADE,
    product_id BIGINT NOT NULL REFERENCES product (id),
    amount     DECIMAL(10, 2) NOT NULL CHECK (amount >= 0),
    PRIMARY KEY (client_id, product_id)
);
