package com.rolomail.embroidery;

import java.time.Instant;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
class EmbroideryJobController {
    private final JdbcClient jdbc;

    EmbroideryJobController(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    record Job(long id, String status, String client, String product, String size, int quantity,
               String place, String stitchText, String logoPreview, Instant receivedAt) {}

    @GetMapping("/api/embroidery/jobs")
    @PreAuthorize("hasAnyRole('EMBROIDERY_EMPLOYEE', 'SALES_REPRESENTATIVE')")
    public List<Job> list() {
        return jdbc.sql("""
                SELECT j.id, j.status, c.company_name AS client, p.name AS product, i.size, i.quantity,
                       j.place, j.stitch_text, j.logo_preview, j.received_at
                FROM embroidery_job j
                JOIN order_item i ON i.id = j.order_item_id
                JOIN product p ON p.id = i.product_id
                JOIN customer_order o ON o.id = i.order_id
                JOIN client c ON c.id = o.client_id
                ORDER BY j.received_at, j.id
                """).query(Job.class).list();
    }
}
