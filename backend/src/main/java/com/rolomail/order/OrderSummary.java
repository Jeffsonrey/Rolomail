package com.rolomail.order;

import java.time.Instant;

/** Read-only history of a company's orders; no order items or account data are loaded. */
public record OrderSummary(Long id, String orderNumber, OrderStatus status, Instant createdAt, Instant submittedAt) {
}
