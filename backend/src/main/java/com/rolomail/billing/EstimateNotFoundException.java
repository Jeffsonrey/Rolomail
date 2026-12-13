package com.rolomail.billing;

/** No order with this id ({@code order_not_found}), or the order has no estimate yet ({@code estimate_not_found}). */
final class EstimateNotFoundException extends RuntimeException {

    private final String code;

    EstimateNotFoundException(String code) {
        super(code);
        this.code = code;
    }

    String code() {
        return code;
    }
}
