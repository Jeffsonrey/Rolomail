package com.rolomail.embroidery;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.security.Principal;
import java.time.Instant;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
class EmbroideryJobController {
    private final JdbcClient jdbc;
    private final JobStatusService statuses;

    EmbroideryJobController(JdbcClient jdbc, JobStatusService statuses) {
        this.jdbc = jdbc;
        this.statuses = statuses;
    }

    record Change(@NotNull JobStatus status, @Size(max = 300) String note) {}

    @PatchMapping("/api/embroidery/jobs/{id}/status")
    @PreAuthorize("hasRole('EMBROIDERY_EMPLOYEE')")
    public Details change(@PathVariable long id, @Valid @RequestBody Change change, Principal actor) {
        statuses.change(id, change.status(), change.note(), actor.getName());
        return details(id);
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

    @GetMapping("/api/embroidery/jobs")
    @PreAuthorize("hasAnyRole('EMBROIDERY_EMPLOYEE', 'SALES_REPRESENTATIVE')")
    public List<Job> list() {
        return jdbc.sql(JOBS + " ORDER BY j.received_at, j.id").query(Job.class).list();
    }

    @GetMapping(value = "/api/embroidery/jobs/{id}/logo", produces = "application/octet-stream")
    @PreAuthorize("hasAnyRole('EMBROIDERY_EMPLOYEE', 'SALES_REPRESENTATIVE')")
    public byte[] download(@PathVariable long id) {
        return jdbc.sql("SELECT dst_content FROM embroidery_job WHERE id = ? AND dst_content IS NOT NULL")
                .param(id).query((rs, row) -> rs.getBytes(1)).optional()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }

    @GetMapping("/api/embroidery/jobs/{id}")
    @PreAuthorize("hasAnyRole('EMBROIDERY_EMPLOYEE', 'SALES_REPRESENTATIVE')")
    public Details details(@PathVariable long id) {
        Job job = jdbc.sql(JOBS + " WHERE j.id = ?").param(id).query(Job.class).optional()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        List<Entry> history = jdbc.sql("""
                SELECT h.new_status AS status, h.changed_at, h.note, coalesce(h.employee_name, u.name) AS employee
                FROM embroidery_job_status_history h
                LEFT JOIN app_user u ON u.auth0_id = h.changed_by
                WHERE h.job_id = ? ORDER BY h.id DESC
                """).param(id).query(Entry.class).list();
        return new Details(job, history);
    }
}
