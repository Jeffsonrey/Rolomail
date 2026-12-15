package com.rolomail.order;

/** Only a DRAFT is a needs sheet the client can still add products to (ROL-74). */
final class OrderNotDraftException extends RuntimeException {}
