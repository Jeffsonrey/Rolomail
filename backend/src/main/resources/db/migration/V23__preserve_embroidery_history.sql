-- Capture the last known display name for older events while preserving existing snapshots.
UPDATE embroidery_job_status_history h
SET employee_name = u.name
FROM app_user u
WHERE h.employee_name IS NULL AND h.changed_by = u.auth0_id;

-- Grandfather long notes written before the limit changed. New writes always enforce 300.
ALTER TABLE embroidery_job_status_history
    ADD CONSTRAINT embroidery_note_length CHECK (char_length(note) <= 300) NOT VALID;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM embroidery_job_status_history WHERE char_length(note) > 300) THEN
        ALTER TABLE embroidery_job_status_history VALIDATE CONSTRAINT embroidery_note_length;
    END IF;
END $$;
