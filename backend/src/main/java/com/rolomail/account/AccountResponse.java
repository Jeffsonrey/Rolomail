package com.rolomail.account;

public record AccountResponse(Long id, String name, String email, Role role, boolean active, Long clientId) {

    static AccountResponse of(AppUser user) {
        return new AccountResponse(user.getId(), user.getName(), user.getEmail(), user.getRole(), user.isActive(),
                user.getClientId());
    }
}
