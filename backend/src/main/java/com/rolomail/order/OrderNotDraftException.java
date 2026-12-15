package com.rolomail.order;

/** Only a DRAFT can still be changed: a placed order takes no new products (ROL-74) and keeps its store (ROL-29). */
final class OrderNotDraftException extends RuntimeException {}
