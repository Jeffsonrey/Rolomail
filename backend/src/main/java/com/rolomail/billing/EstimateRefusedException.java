package com.rolomail.billing;

/**
 * The order cannot get an estimate now (BR-03). The code tells the page which message to show:
 * {@code order_not_reviewed}, {@code standard_client_only}, {@code order_empty}, {@code size_not_priced} or
 * {@code estimate_exists}.
 */
final class EstimateRefusedException extends RuntimeException {

    private final String code;

    EstimateRefusedException(String code) {
        super(code);
        this.code = code;
    }

    String code() {
        return code;
    }
}
