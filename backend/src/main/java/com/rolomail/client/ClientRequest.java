package com.rolomail.client;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

public record ClientRequest(
        @NotBlank(message = "required") @Size(max = 150, message = "tooLong") String companyName,
        @NotBlank(message = "required") @Size(max = 150, message = "tooLong") String contactName,
        @NotBlank(message = "required") @Email(message = "invalidEmail") @Size(max = 254, message = "tooLong") String email,
        @NotBlank(message = "required") @Size(max = 20, message = "tooLong") String phoneNumber,
        @NotBlank(message = "required") @Size(max = 150, message = "tooLong") String street,
        @NotBlank(message = "required") @Size(max = 100, message = "tooLong") String city,
        @NotBlank(message = "required")
        @Pattern(regexp = "(?i)AB|BC|MB|NB|NL|NS|NT|NU|ON|PE|QC|SK|YT", message = "invalidProvince") String province,
        @NotBlank(message = "required") @Pattern(regexp = "[A-Za-z]\\d[A-Za-z][ -]?\\d[A-Za-z]\\d", message = "invalidPostalCode") String postalCode,
        @Size(max = 2000, message = "tooLong") String description,
        @DecimalMin(value = "0.00", message = "creditNonNegative") @Digits(integer = 8, fraction = 2, message = "invalidCredit") BigDecimal approvedCredit,
        PriceLevel priceLevel) {}
