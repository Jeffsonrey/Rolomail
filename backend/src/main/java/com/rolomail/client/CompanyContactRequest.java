package com.rolomail.client;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** UC-05: clients edit contact details only; pricing, credit and company ownership stay server-managed. */
public record CompanyContactRequest(
        @NotNull(message = "required") @Positive(message = "invalidCompany") Long expectedCompanyId,
        @NotBlank(message = "required") @Pattern(regexp = "\\d{1,20}:\\d{1,20}", message = "invalidVersion") String expectedVersion,
        @NotBlank(message = "required") @Size(max = 150, message = "tooLong") String contactName,
        @NotBlank(message = "required") @Email(message = "invalidEmail") @Size(max = 254, message = "tooLong") String email,
        @NotBlank(message = "required") @Size(max = 20, message = "tooLong") String phoneNumber,
        @NotBlank(message = "required") @Size(max = 150, message = "tooLong") String street,
        @NotBlank(message = "required") @Size(max = 100, message = "tooLong") String city,
        @NotBlank(message = "required")
        @Pattern(regexp = "(?i)AB|BC|MB|NB|NL|NS|NT|NU|ON|PE|QC|SK|YT", message = "invalidProvince") String province,
        @NotBlank(message = "required") @Pattern(regexp = "[A-Za-z]\\d[A-Za-z][ -]?\\d[A-Za-z]\\d", message = "invalidPostalCode") String postalCode) {}
