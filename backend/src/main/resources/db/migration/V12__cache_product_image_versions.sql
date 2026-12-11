ALTER TABLE product ADD COLUMN image_version varchar(64);

UPDATE product
SET image_version = concat('legacy-', id);

ALTER TABLE product ALTER COLUMN image_version SET NOT NULL;
