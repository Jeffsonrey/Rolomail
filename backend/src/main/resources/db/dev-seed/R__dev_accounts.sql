-- Development accounts only (ROL-12). Loaded by docker-compose.yml through FLYWAY_LOCATIONS, never in production.
-- Each email matches a user of the Auth0 dev tenant; passwords exist only in Auth0, never in this repository.
-- The Auth0 id is filled in on the first sign-in. Names come from the Figma screens.
INSERT INTO app_user (name, email, role, active) VALUES
    ('Sophie Martin',  'admin@rolomail.test',      'ADMINISTRATOR',        TRUE),
    ('Marc Tremblay',  'sales@rolomail.test',      'SALES_REPRESENTATIVE', TRUE),
    ('Alex Gagnon',    'embroidery@rolomail.test', 'EMBROIDERY_EMPLOYEE',  TRUE),
    ('Julie Tremblay', 'client@rolomail.test',     'BUSINESS_CLIENT',      TRUE),
    ('Paul Bouchard',  'inactive@rolomail.test',   'BUSINESS_CLIENT',      FALSE)
ON CONFLICT DO NOTHING;

-- The company of the Business Client (ROL-26), so that client@rolomail.test can start an order.
-- The name comes from the Figma screens. Added only once, even when this file runs again.
WITH new_client AS (
    INSERT INTO client (company_name, contact_name)
    SELECT 'ABC Construction', 'Julie Tremblay'
    WHERE NOT EXISTS (SELECT 1 FROM contact_information WHERE LOWER(email) = 'contact@abc-construction.test')
    RETURNING id
)
INSERT INTO contact_information (client_id, email, phone_number, street, city, province, postal_code, latitude, longitude)
SELECT id, 'contact@abc-construction.test', '450-555-0142', '1200 rue Saint-Charles Ouest', 'Longueuil', 'QC', 'J4K 1C2',
       45.531000, -73.517000
FROM new_client;

UPDATE app_user SET client_id = (
    SELECT client_id FROM contact_information WHERE LOWER(email) = 'contact@abc-construction.test')
WHERE LOWER(email) = 'client@rolomail.test' AND client_id IS NULL;
