package com.rolomail.embroidery;

import java.time.Instant;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.web.server.ResponseStatusException;

@Repository
class EmbroideryJobRepository {
    private final JdbcClient jdbc;

    EmbroideryJobRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    record Job(long id, String status, String client, String product, String size, int quantity,
               String place, String stitchText, String logoPreview, Instant receivedAt,
               long orderId, String orderStatus, String category, String colour, String salesRep,
               String needsSheet, String dstFilename, String dstSource) {}

    record Entry(String status, Instant changedAt, String note, String employee) {}
    record Details(Job job, List<Entry> history) {}

    private static final String JOBS = """
                SELECT j.id, j.status, c.company_name AS client, p.name AS product, i.size, i.quantity,
                       j.place, j.stitch_text, j.logo_preview, j.received_at,
                       o.id AS order_id, o.status AS order_status, p.category, i.colour,
                       rep.name AS sales_rep, o.needs_sheet_ref AS needs_sheet, j.dst_filename, j.dst_source
                FROM embroidery_job j
                JOIN order_item i ON i.id = j.order_item_id
                JOIN product p ON p.id = i.product_id
                JOIN customer_order o ON o.id = i.order_id
                JOIN client c ON c.id = o.client_id
                LEFT JOIN app_user rep ON rep.id = o.sales_rep_id
                """;

    List<Job> list() {
        return jdbc.sql(JOBS + " ORDER BY j.received_at, j.id").query(Job.class).list();
    }

    byte[] download(long id) {
        return jdbc.sql("SELECT dst_content FROM embroidery_job WHERE id = ? AND dst_content IS NOT NULL")
                .param(id).query((rs, row) -> rs.getBytes(1)).optional()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }

    Details details(long id) {
        Job job = jdbc.sql(JOBS + " WHERE j.id = ?").param(id).query(Job.class).optional()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        List<Entry> history = jdbc.sql("""
                SELECT h.new_status AS status, h.changed_at, h.note, h.employee_name AS employee
                FROM embroidery_job_status_history h
                WHERE h.job_id = ? ORDER BY h.id DESC
                """).param(id).query(Entry.class).list();
        return new Details(job, history);
    }
}
