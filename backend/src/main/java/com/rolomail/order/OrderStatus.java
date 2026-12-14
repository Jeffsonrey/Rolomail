package com.rolomail.order;

/**
 * Where an order is in UC-17. DRAFT is the needs sheet; REVIEWED is an order the Sales Representative checked and
 * can make an estimate for (ROL-75). Moving to REVIEWED comes with ROL-32, the other statuses with the next tickets.
 */
public enum OrderStatus {
    DRAFT,
    REVIEWED,
    APPROVED,
    IN_PRODUCTION,
    READY
}
