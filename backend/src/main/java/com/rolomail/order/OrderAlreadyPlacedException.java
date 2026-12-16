package com.rolomail.order;

/** ROL-29: an order is placed only once, and keeps the number it got the first time. */
final class OrderAlreadyPlacedException extends RuntimeException {

    private final String orderNumber;

    OrderAlreadyPlacedException(String orderNumber) {
        this.orderNumber = orderNumber;
    }

    String orderNumber() {
        return orderNumber;
    }
}
