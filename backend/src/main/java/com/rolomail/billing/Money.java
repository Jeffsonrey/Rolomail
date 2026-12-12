package com.rolomail.billing;

import java.math.BigDecimal;
import java.math.RoundingMode;

/** The one rounding rule of billing: to the cent, half a cent goes up. */
final class Money {

    static final BigDecimal ZERO = new BigDecimal("0.00");

    private Money() {
    }

    static BigDecimal round(BigDecimal amount) {
        return amount.setScale(2, RoundingMode.HALF_UP);
    }

    /** The exact share of an amount, not rounded. */
    static BigDecimal percentOf(BigDecimal amount, BigDecimal percent) {
        return amount.multiply(percent).movePointLeft(2);
    }
}
