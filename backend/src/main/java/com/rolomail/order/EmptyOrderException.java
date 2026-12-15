package com.rolomail.order;

/** BR-01: an order without any item cannot be placed (ROL-29, second criterion). */
final class EmptyOrderException extends RuntimeException {}
