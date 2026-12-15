-- Run after V22 (embroidery status history) and V23 (needs-sheet item details).
-- Both rows are versioned: contactName belongs to client, while phone/address belong to contact_information.
ALTER TABLE client ADD COLUMN version BIGINT NOT NULL DEFAULT 0;
ALTER TABLE contact_information ADD COLUMN version BIGINT NOT NULL DEFAULT 0;
