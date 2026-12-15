ALTER TABLE app_user
    ADD COLUMN preferred_language VARCHAR(2) CHECK (preferred_language IN ('EN', 'FR'));
