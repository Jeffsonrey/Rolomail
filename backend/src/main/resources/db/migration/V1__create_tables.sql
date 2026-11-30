-- Baseline schema (ROL-23). Only the store table exists at the start;
-- each later ticket adds its own tables in a new file (V3__..., V4__...). Never edit a migration that is merged.

-- Store aggregate (System Document, DDD view 2: Identity & Access).
CREATE TABLE store (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name         VARCHAR(100)  NOT NULL UNIQUE,
    phone_number VARCHAR(20)   NOT NULL,
    street       VARCHAR(150)  NOT NULL,
    city         VARCHAR(100)  NOT NULL,
    postal_code  VARCHAR(7)    NOT NULL,
    -- Coordinates are used to list stores from the nearest to the furthest (UC-17).
    latitude     NUMERIC(9, 6) NOT NULL CHECK (latitude BETWEEN -90 AND 90),
    longitude    NUMERIC(9, 6) NOT NULL CHECK (longitude BETWEEN -180 AND 180),
    active       BOOLEAN       NOT NULL DEFAULT TRUE
);
