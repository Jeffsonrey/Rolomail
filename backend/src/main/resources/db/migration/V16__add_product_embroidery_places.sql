ALTER TABLE product
    DROP CONSTRAINT IF EXISTS product_embroidery_place_check;

ALTER TABLE product
    ADD CONSTRAINT product_embroidery_place_check
    CHECK (embroidery_place IN (
        'NONE',
        'FRONT_TOP_LEFT',
        'FRONT_TOP_RIGHT',
        'LEFT_SLEEVE',
        'RIGHT_SLEEVE',
        'BACK',
        'BIG_FRONT',
        'BIG_BACK'
    ));
