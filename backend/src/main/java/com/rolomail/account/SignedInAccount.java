package com.rolomail.account;

/** The active account behind the current request, read from the database after the token is checked. */
public record SignedInAccount(Long id, String name, String email, Role role) {

    static SignedInAccount of(AppUser user) {
        return new SignedInAccount(user.getId(), user.getName(), user.getEmail(), user.getRole());
    }
}
