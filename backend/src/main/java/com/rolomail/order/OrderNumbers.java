package com.rolomail.order;

import java.time.Instant;
import java.time.ZoneId;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * BR-17: gives every placed order a unique number, ORD-<year>-<sequence>, for example ORD-2026-037 (ROL-29). The
 * sequence starts again at 1 each year and has at least three digits.
 */
@Component
class OrderNumbers {

    /** The franchise is on the South Shore of Montreal: the year changes at midnight there. */
    static final ZoneId FRANCHISE_ZONE = ZoneId.of("America/Toronto");

    private final JdbcClient jdbc;

    OrderNumbers(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /**
     * The next number of the year of {@code at}. One statement takes it and locks the year's counter row until the
     * transaction ends, so two orders placed at the same time never get the same number (no max()+1 in code). The
     * unique constraint on customer_order.order_number is the last safety net.
     */
    String next(Instant at) {
        int year = at.atZone(FRANCHISE_ZONE).getYear();
        int sequence = jdbc.sql("""
                INSERT INTO order_number_counter (year, last_number) VALUES (:year, 1)
                ON CONFLICT (year) DO UPDATE SET last_number = order_number_counter.last_number + 1
                RETURNING last_number
                """).param("year", year).query(Integer.class).single();
        return format(year, sequence);
    }

    static String format(int year, int sequence) {
        return "ORD-%d-%03d".formatted(year, sequence);
    }
}
