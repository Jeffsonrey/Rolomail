package com.rolomail.order;

/**
 * Where an order is in UC-17. DRAFT is the needs sheet; SUBMITTED is an order the client placed and can no longer
 * change (ROL-29); REVIEWED is an order the Sales Representative checked and
 * can make an estimate for (ROL-75). Moving to REVIEWED comes with ROL-32, the other statuses with the next tickets.
 */
public enum OrderStatus {
    DRAFT,
    SUBMITTED,
    REVIEWED,
    APPROVED,
    IN_PRODUCTION,
    READY
}
