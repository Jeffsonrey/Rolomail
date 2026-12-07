-- ROL-15, second criterion: a Business Client account belongs to a company (the client of UC-01),
-- and several accounts can belong to the same company.
ALTER TABLE app_user ADD COLUMN client_id BIGINT REFERENCES client (id);

-- Only Business Client accounts have a company. The API also requires one for every new Business Client;
-- the database does not, because the development seed has Business Clients without a company.
ALTER TABLE app_user ADD CONSTRAINT app_user_company_only_for_business_clients
    CHECK (client_id IS NULL OR role = 'BUSINESS_CLIENT');

CREATE INDEX app_user_client ON app_user (client_id);
