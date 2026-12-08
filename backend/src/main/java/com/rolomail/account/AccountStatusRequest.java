package com.rolomail.account;

import jakarta.validation.constraints.NotNull;

/** Deactivates ({@code false}) or reactivates ({@code true}) an account (ROL-16). */
public record AccountStatusRequest(@NotNull Boolean active) {}
