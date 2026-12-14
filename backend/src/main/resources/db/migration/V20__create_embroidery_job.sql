CREATE TABLE embroidery_job (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_item_id BIGINT NOT NULL UNIQUE REFERENCES order_item(id),
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','IN_PROGRESS','COMPLETED')),
    place VARCHAR(30) NOT NULL CHECK (place IN ('FRONT_TOP_LEFT','FRONT_TOP_RIGHT','LEFT_SLEEVE','RIGHT_SLEEVE','BACK','BIG_FRONT','BIG_BACK')),
    stitch_text TEXT,
    logo_preview TEXT,
    received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (coalesce(length(trim(stitch_text)), 0) > 0 OR coalesce(length(trim(logo_preview)), 0) > 0)
);
