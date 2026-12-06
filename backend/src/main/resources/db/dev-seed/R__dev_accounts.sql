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
