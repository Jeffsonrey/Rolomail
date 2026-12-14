-- Use separate inactive products to keep the sample items out of the customer catalog.
DO $$
DECLARE
    sample_order BIGINT;
    sample_item BIGINT;
    sample RECORD;
    -- 64x64 shirt thumbnail for the sales catalog, separate from the client's stitch logo.
    thumbnail CONSTANT TEXT := 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAMAAACdt4HsAAAABlBMVEX49vQeKUi4L96FAAAAYUlEQVR4nO3TMQ7AIAxD0eT+l+4CohUkbulAhu/VzhMLZqRYfORjOU1yIBDcs03ezgsBiBcuJqJeDBQg++dip79NRB0OZP7ed2H/vgkAADWAF98yPwIAAAAAAACoDJAjuQAGlAhn4D0KMgAAAABJRU5ErkJggg==';
    logo TEXT := 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 60"%3E%3Cpath fill="%231e2948" d="M0 25L50 0L100 25V60H0Z"/%3E%3Ctext x="50" y="49" text-anchor="middle" fill="white" font-size="30"%3EABC%3C/text%3E%3C/svg%3E';
BEGIN
    -- Repair previous seed runs without replacing any manually edited images.
    UPDATE product SET image_data_url = thumbnail, image_version = 'demo-shirt-v2'
    WHERE style_number IN ('DEV-EMB-1', 'DEV-EMB-2', 'DEV-EMB-3') AND image_data_url = logo;

    FOR sample IN
        INSERT INTO product(name, style_number, category, base_price, image_data_url, image_version, embroidery_place, active)
        VALUES ('Polo', 'DEV-EMB-1', 'TOPS', 20, thumbnail, 'demo-shirt-v2', 'FRONT_TOP_LEFT', false),
               ('Softshell', 'DEV-EMB-2', 'OUTERWEAR', 50, thumbnail, 'demo-shirt-v2', 'RIGHT_SLEEVE', false),
               ('T-shirt', 'DEV-EMB-3', 'TOPS', 15, thumbnail, 'demo-shirt-v2', 'BACK', false)
        ON CONFLICT DO NOTHING RETURNING *
    LOOP
        IF sample_order IS NULL THEN
            INSERT INTO customer_order(client_id, created_by)
            SELECT client_id, id FROM app_user WHERE lower(email) = 'client@rolomail.test'
            RETURNING id INTO sample_order;
        END IF;
        INSERT INTO order_item(order_id, product_id, size, quantity)
        VALUES (sample_order, sample.id, 'L', 30) RETURNING id INTO sample_item;
        INSERT INTO embroidery_job(order_item_id, place, stitch_text, logo_preview)
        VALUES (sample_item, sample.embroidery_place,
                CASE WHEN sample.name <> 'Softshell' THEN 'ABC Construction' END,
                CASE WHEN sample.name <> 'T-shirt' THEN logo END);
        IF sample.name <> 'Polo' THEN
            UPDATE embroidery_job SET status = CASE WHEN sample.name = 'Softshell' THEN 'IN_PROGRESS' ELSE 'COMPLETED' END
            WHERE order_item_id = sample_item;
        END IF;
    END LOOP;
END $$;

-- Add 26 items to the original three on both fresh and existing development databases.
-- Each sample company has one order. Its reserved contact email prevents duplicate orders.
DO $$
DECLARE
    company RECORD;
    customer BIGINT;
    sample_order BIGINT;
    sample_item BIGINT;
    garment RECORD;
    logo TEXT;
    n INTEGER := 0;
BEGIN
    FOR company IN SELECT * FROM (VALUES
        ('Transport Bouchard', 'TB', '214466', 5),
        ('Les Entreprises Gagné', 'EG', '913129', 5),
        ('Clinique Dentaire Fortin', 'CDF', '126659', 4),
        ('Atelier Laurent', 'AL', '533478', 4),
        ('Café du Parc', 'CP', '80451d', 4),
        ('Garage Roy', 'GR', '303744', 4)
    ) AS companies(company_name, initials, colour, items)
    LOOP
        IF EXISTS (SELECT 1 FROM contact_information
                   WHERE lower(email) = lower(company.initials) || '@embroidery.test') THEN
            n := n + company.items;
            CONTINUE;
        END IF;

        INSERT INTO client(company_name, contact_name)
        VALUES (company.company_name, 'Camille Martin') RETURNING id INTO customer;
        INSERT INTO contact_information(client_id, email, phone_number, street, city, province, postal_code)
        VALUES (customer, lower(company.initials) || '@embroidery.test', '450-555-0142',
                '1200 rue Saint-Charles', 'Longueuil', 'QC', 'J4K 1A1');
        INSERT INTO customer_order(client_id, created_by)
        SELECT customer, id FROM app_user WHERE lower(email) = 'client@rolomail.test'
        RETURNING id INTO sample_order;

        logo := 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 60"%3E'
             || '%3Crect width="100" height="60" rx="12" fill="%23' || company.colour || '"/%3E'
             || '%3Ctext x="50" y="41" text-anchor="middle" fill="white" font-size="32"%3E'
             || company.initials || '%3C/text%3E%3C/svg%3E';
        FOR i IN 1..company.items LOOP
            n := n + 1;
            SELECT * INTO STRICT garment FROM product WHERE style_number = 'DEV-EMB-' || (1 + n % 3);
            INSERT INTO order_item(order_id, product_id, size, quantity)
            VALUES (sample_order, garment.id, (ARRAY['S','M','L','XL','XXL'])[i], 5 + (n * 7) % 36)
            RETURNING id INTO sample_item;
            INSERT INTO embroidery_job(order_item_id, status, place, stitch_text, logo_preview, received_at)
            VALUES (sample_item,
                    CASE WHEN i = 1 THEN 'PENDING'
                         WHEN i = 2 AND n <= 12 THEN 'IN_PROGRESS' ELSE 'COMPLETED' END,
                    garment.embroidery_place,
                    CASE WHEN n % 3 <> 1 THEN company.company_name END,
                    CASE WHEN n % 3 <> 0 THEN logo END,
                    now() - (28 - n) * interval '12 hours');
        END LOOP;
    END LOOP;
END $$;
