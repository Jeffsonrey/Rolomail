package com.rolomail.order;

/** No order with this id, or it belongs to another company: both answer the same, so ids reveal nothing. */
final class OrderNotFoundException extends RuntimeException {}
