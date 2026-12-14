package com.rolomail.embroidery;

import com.rolomail.embroidery.EmbroideryJobRepository.Details;
import com.rolomail.order.OrderStatus;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
class JobStatusService {
    private static final Set<OrderStatus> ELIGIBLE = Set.of(OrderStatus.APPROVED, OrderStatus.IN_PRODUCTION);
    private final JdbcClient jdbc;
    private final EmbroideryJobRepository jobs;
    private record LockedOrder(long id, OrderStatus status) {}

    JobStatusService(JdbcClient jdbc, EmbroideryJobRepository jobs) {
        this.jobs = jobs;
        this.jdbc = jdbc;
    }

    @Transactional
    public Details change(long id, JobStatus next, String note, String actor) {
        // Serialize sibling updates before reading status so concurrent final jobs cannot miss READY.
        LockedOrder order = jdbc.sql("""
                SELECT o.id, o.status FROM customer_order o
                JOIN order_item i ON i.order_id = o.id
                JOIN embroidery_job j ON j.order_item_id = i.id
                WHERE j.id = ? FOR UPDATE OF o
                """).param(id).query(LockedOrder.class).optional()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        JobStatus current = JobStatus.valueOf(jdbc.sql("SELECT status FROM embroidery_job WHERE id = ?")
                .param(id).query(String.class).single());
        if (!current.canMoveTo(next)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Status can only move forward.");
        }
        if (!ELIGIBLE.contains(order.status())) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_CONTENT,
                    "Order must be approved or in production.");
        }
        jdbc.sql("UPDATE embroidery_job SET status = ? WHERE id = ?").params(next.name(), id).update();
        jdbc.sql("""
                INSERT INTO embroidery_job_status_history(job_id, previous_status, new_status, changed_by, note, employee_name)
                VALUES (?, ?, ?, ?, ?, (SELECT name FROM app_user WHERE auth0_id = ?))
                """).params(id, current.name(), next.name(), actor, note, actor).update();
        if (next == JobStatus.IN_PROGRESS) {
            jdbc.sql("""
                    UPDATE customer_order SET status = 'IN_PRODUCTION', updated_at = now()
                    WHERE id = ? AND status = 'APPROVED'
                    """).param(order.id()).update();
        } else {
            jdbc.sql("""
                    UPDATE customer_order o SET status = 'READY', updated_at = now()
                    WHERE o.id = ? AND NOT EXISTS (
                        SELECT 1 FROM order_item i JOIN embroidery_job j ON j.order_item_id = i.id
                        WHERE i.order_id = o.id AND j.status <> 'COMPLETED'
                    )
                    """).param(order.id()).update();
        }
        return jobs.details(id);
    }
}
