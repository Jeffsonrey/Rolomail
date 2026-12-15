package com.rolomail.account;

/**
 * The active account behind the current request, read from the database after the token is checked.
 * {@code clientId} is the company of a Business Client (ROL-26); it is null for every other role and for a
 * Business Client no administrator has linked yet. Only the server sets it, never the request.
 */
public record SignedInAccount(Long id, String name, String email, Role role, Long clientId,
        PreferredLanguage preferredLanguage) {

    static SignedInAccount of(AppUser user) {
        return new SignedInAccount(user.getId(), user.getName(), user.getEmail(), user.getRole(), user.getClientId(),
                user.getPreferredLanguage());
    }

    public boolean hasCompany() {
        return clientId != null;
    }
}
