-- ROL-74 (UC-04 Set Needs): a needs sheet line also keeps the chosen colour and the client's notes.
-- Colour is empty for a product without colours; it has the length of product_colour.name.
-- The embroidery place is not copied here: it always comes from the product (BR-20).
ALTER TABLE order_item
    ADD COLUMN colour VARCHAR(40) CHECK (colour IS NULL OR length(trim(colour)) > 0),
    ADD COLUMN notes  VARCHAR(500);
