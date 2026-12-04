-- Accounts that can sign in (ROL-12, System Document: User aggregate, Identity & Access).
-- Auth0 only proves who the person is; the role and the active flag live here (Auth0 roles are not in its free plan).
CREATE TABLE app_user (
    id       BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    -- The Auth0 "sub" of the person. Empty until the first sign-in links the account by its email.
    auth0_id VARCHAR(128) UNIQUE,
    name     VARCHAR(100) NOT NULL,
    email    VARCHAR(254) NOT NULL,
    -- One role per user.
    role     VARCHAR(30)  NOT NULL CHECK (role IN
                 ('BUSINESS_CLIENT', 'SALES_REPRESENTATIVE', 'EMBROIDERY_EMPLOYEE', 'ADMINISTRATOR')),
    -- A deactivated account can still pass Auth0, but RoloMail refuses every call (403).
    active   BOOLEAN      NOT NULL DEFAULT TRUE
);

-- Two accounts cannot share an email, whatever the capitals.
CREATE UNIQUE INDEX app_user_email_unique ON app_user (LOWER(email));
