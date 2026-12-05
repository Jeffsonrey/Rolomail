package com.rolomail.account;

public record AccountResponse(Long id, String name, String email, Role role, boolean active) {

    static AccountResponse of(AppUser user) {
        return new AccountResponse(user.getId(), user.getName(), user.getEmail(), user.getRole(), user.isActive());
    }
}
