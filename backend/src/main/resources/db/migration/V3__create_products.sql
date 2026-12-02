CREATE TABLE product (
    id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name               VARCHAR(120) NOT NULL CHECK (length(trim(name)) > 0),
    style_number       VARCHAR(40)  NOT NULL CHECK (length(trim(style_number)) > 0),
    category           VARCHAR(30)  NOT NULL CHECK (category IN ('TOPS', 'BOTTOMS', 'OUTERWEAR', 'ACCESSORIES', 'FOOTWEAR')),
    base_price         NUMERIC(10, 2) NOT NULL CHECK (base_price > 0),
    image_data_url     TEXT NOT NULL CHECK (length(image_data_url) > 0),
    embroidery_place   VARCHAR(30) NOT NULL CHECK (embroidery_place IN ('NONE', 'FRONT_TOP_LEFT', 'FRONT_TOP_RIGHT', 'LEFT_SLEEVE', 'RIGHT_SLEEVE', 'BACK'))
);

-- Product style numbers are unique even when entered with different letter casing.
CREATE UNIQUE INDEX uq_product_style_number_ci ON product (lower(style_number));
