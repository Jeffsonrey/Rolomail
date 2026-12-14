-- Local Figma examples. The DST files are demo lettering, never client artwork.
DO $$
DECLARE
    cap BIGINT;
    sample_order BIGINT;
    item BIGINT;
    rep BIGINT := (SELECT id FROM app_user WHERE email = 'sales@rolomail.test');
    creator BIGINT := (SELECT id FROM app_user WHERE email = 'client@rolomail.test');
    transport BIGINT := (SELECT client_id FROM contact_information WHERE lower(email) = 'tb@embroidery.test');
BEGIN
    INSERT INTO product(name, style_number, category, base_price, image_data_url, image_version, embroidery_place, active)
    VALUES ('Cap', 'DEV-EMB-CAP', 'ACCESSORIES', 24, 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAMAAACdt4HsAAAADFBMVEX49vQxRGEcKUNGX4QkYP7xAAAAjklEQVR4nO3SQQrAIAxEUZ3e/87FtlCwJpkoqIX8lZt5ZGFKUbR9KP0XyDnnCyiPrnXV4NxD3Ef3E1AARoAK2AIMwBJgAroAAtAEUIAijAIgAUkADQjCcgAOoCmMAnABDSGADQA4mwQcUgQgbt80gJjXRMf8e8WTY98W1gMeobnnv5U0JwltbinENoqi6Z0WlAo69LgX8QAAAABJRU5ErkJggg==', 'demo-cap-v1', 'BIG_FRONT', false)
    ON CONFLICT DO NOTHING;
    SELECT id INTO STRICT cap FROM product WHERE style_number = 'DEV-EMB-CAP';
    INSERT INTO product_size(product_id, name) VALUES (cap, 'One size') ON CONFLICT DO NOTHING;
    INSERT INTO product_colour(product_id, name) VALUES (cap, 'Black') ON CONFLICT DO NOTHING;

    -- Accommodate the earlier cap fixture without resetting saved changes.
    IF NOT EXISTS (SELECT 1 FROM embroidery_job WHERE id = 1044) THEN
        INSERT INTO customer_order(client_id, created_by, status) VALUES (transport, creator, 'APPROVED')
        RETURNING id INTO sample_order;
        INSERT INTO order_item(order_id, product_id, size, quantity, colour)
        VALUES (sample_order, cap, 'One size', 15, 'Black') RETURNING id INTO item;
        INSERT INTO embroidery_job(id, order_item_id, place, logo_preview)
        OVERRIDING SYSTEM VALUE VALUES (1044, item, 'BIG_FRONT', 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"%3E%3Ctext x="40" y="48" text-anchor="middle" font-family="sans-serif" font-size="24"%3ETB%3C/text%3E%3C/svg%3E');
    END IF;

    SELECT i.id, i.order_id INTO item, sample_order FROM order_item i
    JOIN embroidery_job j ON j.order_item_id = i.id
    WHERE j.id = 1044 AND i.product_id = cap AND j.dst_filename IS NULL;
    IF FOUND THEN
        UPDATE product SET name = 'Cap' WHERE id = cap AND name = 'Baseball cap';
        UPDATE customer_order SET client_id = transport, sales_rep_id = rep, needs_sheet_ref = 'NS-2026-032',
            status = CASE WHEN status = 'REVIEWED' THEN 'APPROVED' ELSE status END WHERE id = sample_order;
        UPDATE order_item SET quantity = 15, colour = 'Black' WHERE id = item;
        UPDATE embroidery_job SET stitch_text = NULL, received_at = '2026-11-02 09:40 America/Toronto',
            logo_preview = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"%3E%3Ctext x="40" y="48" text-anchor="middle" font-family="sans-serif" font-size="24"%3ETB%3C/text%3E%3C/svg%3E', dst_filename = 'bouchard-logo.dst', dst_source = 'DEMO',
            dst_content = decode('TEE6RGVtbyBUQiAgICAgICAgIA1TVDogICAgIDE3DUNPOiAgMA0rWDogIDE0MA0tWDogICAgMA0rWTogIDEwMA0tWTogICAgMA1BWDorICAgODANQVk6KyAgICAwDU1YOisgICAgMA1NWTorICAgIDANUEQ6KioqKioqDRogICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAAAIMECgcACoNgEBOSKqdgEBMFBQNapQNQoAOlCgMKCgMFBQNapQOgAANVqgMKCgMAAPM=', 'base64') WHERE id = 1044;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM embroidery_job WHERE id = 1042) THEN
        INSERT INTO customer_order(client_id, created_by, status, sales_rep_id, needs_sheet_ref)
        SELECT client_id, id, 'IN_PRODUCTION', rep, 'NS-2026-031' FROM app_user WHERE id = creator
        RETURNING id INTO sample_order;
        INSERT INTO order_item(order_id, product_id, size, quantity, colour)
        SELECT sample_order, id, 'L', 30, 'Navy' FROM product WHERE style_number = 'DEV-EMB-1'
        RETURNING id INTO item;
        INSERT INTO embroidery_job(id, order_item_id, status, place, stitch_text, received_at,
                                   logo_preview, dst_filename, dst_source, dst_content)
        OVERRIDING SYSTEM VALUE VALUES (1042, item, 'IN_PROGRESS', 'FRONT_TOP_LEFT', 'ABC Construction',
            '2026-11-03 14:12 America/Toronto', 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"%3E%3Ctext x="40" y="48" text-anchor="middle" font-family="sans-serif" font-size="24"%3EABC%3C/text%3E%3C/svg%3E', 'abc-logo.dst', 'DEMO',
            decode('TEE6RGVtbyBBQkMgICAgICAgIA1TVDogICAgIDI3DUNPOiAgMA0rWDogIDIyMA0tWDogICAgMA0rWTogIDEwMA0tWTogICAgMA1BWDorICAyMjANQVk6LSAgIDkwDU1YOisgICAgMA1NWTorICAgIDANUEQ6KioqKioqDRogICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICBgEJOQJSNgFROhpYsFBQMgVaNgEBMFBQNapQNQoAOlCgMKCgMFBQNapQOgAANVqgMKCgOZgoeZgoelCgMFCgOlWgMQoBOqVQMKBQOqBQMAAPM=', 'base64'));
        INSERT INTO embroidery_job_status_history(job_id, previous_status, new_status, changed_by, employee_name, changed_at, note)
        VALUES (1042, 'PENDING', 'IN_PROGRESS', 'demo', 'Alex Gagnon', '2026-11-05 10:04 America/Toronto', 'Thread colour confirmed.');
    END IF;

    PERFORM setval(pg_get_serial_sequence('embroidery_job', 'id'),
                   greatest(1044, (SELECT last_value FROM embroidery_job_id_seq)));
END $$;
