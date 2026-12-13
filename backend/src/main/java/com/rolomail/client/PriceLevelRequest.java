package com.rolomail.client;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;

public record PriceLevelRequest(
        @NotNull(message = "required") PriceLevel priceLevel,
        @DecimalMin(value = "0.00", message = "creditNonNegative")
        @Digits(integer = 8, fraction = 2, message = "invalidCredit") BigDecimal approvedCredit) {}
