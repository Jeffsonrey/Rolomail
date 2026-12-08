package com.rolomail.account;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * What the Administrator can change on an account (ROL-16): the name and the role. The email stays, because it links
 * the account to the person's Auth0 sign-in. {@code clientId} is required for a Business Client, ignored otherwise.
 */
public record UpdateAccountRequest(
        @NotBlank(message = "Name is required.")
        @Size(max = 100, message = "Name must be 100 characters or fewer.")
        String name,
        @NotNull(message = "Choose a role.")
        Role role,
        Long clientId
) {}
