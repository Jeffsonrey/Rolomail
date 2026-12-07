ALTER TABLE product
    ADD COLUMN standard_discount NUMERIC(5, 2) NOT NULL DEFAULT 0
    CHECK (standard_discount BETWEEN 0 AND 100);

CREATE TABLE product_size (
    product_id BIGINT NOT NULL REFERENCES product(id) ON DELETE CASCADE,
    name VARCHAR(40) NOT NULL CHECK (length(trim(name)) > 0),
    extra_price NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (extra_price >= 0),
    PRIMARY KEY (product_id, name)
);

CREATE TABLE product_colour (
    product_id BIGINT NOT NULL REFERENCES product(id) ON DELETE CASCADE,
    name VARCHAR(40) NOT NULL CHECK (length(trim(name)) > 0),
    PRIMARY KEY (product_id, name)
);
