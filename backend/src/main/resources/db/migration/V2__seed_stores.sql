-- The L'Équipeur stores of the South Shore franchise (System Document, section 1.1).
-- Addresses and phones: public store directories (shopping-canada.com, locally.com, Yellow Pages),
-- confirmed by Mathieu Atallah on Nov 27, 2026. Sainte-Julie was removed: there is no store there.
-- Coordinates: OpenStreetMap Nominatim for each street address.
-- Once this file is merged, never edit it: correct the data in a NEW migration (V3__...).
INSERT INTO store (name, phone_number, street, city, postal_code, latitude, longitude) VALUES
    ('L''Équipeur Greenfield Park', '450-672-7982', '5000 boulevard Taschereau', 'Greenfield Park', 'J4V 3M3', 45.482220, -73.465070),
    ('L''Équipeur Longueuil', '450-679-3840', '825 rue Saint-Laurent Ouest, local 71', 'Longueuil', 'J4K 2V1', 45.528903, -73.513254),
    ('L''Équipeur Boucherville', '450-449-2929', '582 chemin de Touraine, local 1204', 'Boucherville', 'J4B 5E4', 45.574460, -73.406186),
    ('L''Équipeur Brossard', '450-926-1030', '9700 boulevard Leduc, local 5', 'Brossard', 'J4Y 0B3', 45.440914, -73.437364),
    ('L''Équipeur Saint-Bruno', '450-461-2011', '1191 boulevard des Promenades', 'Saint-Bruno-de-Montarville', 'J3V 6H1', 45.502460, -73.377074),
    ('L''Équipeur Beloeil', '450-536-1010', '600 boulevard Sir-Wilfrid-Laurier', 'Beloeil', 'J3G 4J2', 45.562278, -73.208676);
