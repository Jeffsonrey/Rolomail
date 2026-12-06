-- Client Management (System Document, UC-01 / US-04.1).
-- A client is the company; its contact details and geocoded address are a
-- one-to-one value object so they can be replaced together when the address changes.
CREATE TABLE client (
    id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_name     VARCHAR(150) NOT NULL,
    contact_name     VARCHAR(150) NOT NULL,
    description      TEXT,
    price_level      VARCHAR(12) NOT NULL DEFAULT 'STANDARD'
        CHECK (price_level IN ('STANDARD', 'NEGOTIATED')),
    -- Approved credit is stored for display only; it does not authorize spending.
    approved_credit  NUMERIC(10, 2)
        CHECK (approved_credit IS NULL OR approved_credit >= 0)
);

CREATE TABLE contact_information (
    client_id       BIGINT PRIMARY KEY REFERENCES client (id) ON DELETE CASCADE,
    email           VARCHAR(254) NOT NULL,
    phone_number    VARCHAR(20) NOT NULL,
    street          VARCHAR(150) NOT NULL,
    city            VARCHAR(100) NOT NULL,
    province        VARCHAR(2) NOT NULL CHECK (province ~ '^[A-Z]{2}$'),
    postal_code     VARCHAR(7) NOT NULL,
    -- UC-01 permits saving when geocoding has no result; retry on a later address change.
    latitude        NUMERIC(9, 6),
    longitude       NUMERIC(9, 6),
    CONSTRAINT ck_contact_information_coordinates_pair
        CHECK ((latitude IS NULL) = (longitude IS NULL)),
    CONSTRAINT ck_contact_information_latitude
        CHECK (latitude IS NULL OR latitude BETWEEN -90 AND 90),
    CONSTRAINT ck_contact_information_longitude
        CHECK (longitude IS NULL OR longitude BETWEEN -180 AND 180)
);

-- BR-14: email is unique across clients, regardless of letter casing.
CREATE UNIQUE INDEX uq_contact_information_email_lower
    ON contact_information (LOWER(email));
