package com.rolomail.client;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.util.List;

public record NegotiatedPricesRequest(@NotNull(message = "required") List<@NotNull(message = "required") @Valid Price> prices) {

    public record Price(
            @NotNull(message = "required") Long productId,
            @NotNull(message = "required")
            @DecimalMin(value = "0", message = "{negotiatedPriceNonNegative}")
            @Digits(integer = 8, fraction = 2, message = "invalidPrice") BigDecimal amount) {}
}
