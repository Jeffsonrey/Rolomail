package com.rolomail.order;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

@Service
public class OrderProductionService {
    private final JdbcClient jdbc;

    public OrderProductionService(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public void markInProduction(long orderId) {
        jdbc.sql("""
                UPDATE customer_order SET status = 'IN_PRODUCTION', updated_at = now()
                WHERE id = ? AND status = 'APPROVED'
                """).param(orderId).update();
    }

    public void markReady(long orderId) {
        jdbc.sql("""
                UPDATE customer_order SET status = 'READY', updated_at = now()
                WHERE id = ? AND status IN ('APPROVED', 'IN_PRODUCTION')
                """).param(orderId).update();
    }
}
