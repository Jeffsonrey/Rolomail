-- The original demo seeded progressed jobs without events. Supply one demo event only for those jobs.
INSERT INTO embroidery_job_status_history(job_id, previous_status, new_status, changed_by, changed_at)
SELECT j.id, 'PENDING', j.status, 'demo', least(j.received_at + interval '1 hour', clock_timestamp())
FROM embroidery_job j
JOIN order_item i ON i.id = j.order_item_id
JOIN product p ON p.id = i.product_id
WHERE p.style_number IN ('DEV-EMB-1', 'DEV-EMB-2', 'DEV-EMB-3')
  AND j.status <> 'PENDING'
  AND NOT EXISTS (SELECT 1 FROM embroidery_job_status_history h WHERE h.job_id = j.id);
