-- ROL-49: the Administrator's account list is sorted by name and filtered by role and by status.
-- The name index also carries the id, the second sort key, so a page is read in order without sorting.
CREATE INDEX app_user_name ON app_user (name, id);
CREATE INDEX app_user_role ON app_user (role);
CREATE INDEX app_user_active ON app_user (active);
