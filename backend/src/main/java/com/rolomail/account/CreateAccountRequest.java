package com.rolomail.account;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * What the Administrator fills in to create an account (ROL-15). One role per account; {@code clientId} is the
 * company of a Business Client, required for that role and ignored for the others.
 */
public record CreateAccountRequest(
        @NotBlank(message = "Name is required.")
        @Size(max = 100, message = "Name must be 100 characters or fewer.")
        String name,
        @NotBlank(message = "Email is required.")
        @Email(message = "Enter a valid email.")
        @Size(max = 254, message = "Email must be 254 characters or fewer.")
        String email,
        @NotNull(message = "Choose a role.")
        Role role,
        Long clientId
) {}
