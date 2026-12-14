package com.rolomail.order;

/** BR-13: an inactive product cannot be added to a needs sheet (ROL-74, third criterion). */
final class ProductInactiveException extends RuntimeException {}
