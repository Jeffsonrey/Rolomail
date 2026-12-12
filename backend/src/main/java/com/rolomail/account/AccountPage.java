package com.rolomail.account;

import java.util.List;
import org.springframework.data.domain.Page;

/** One page of the account list (ROL-49). {@code page} starts at 0. */
public record AccountPage(List<AccountResponse> items, int page, int size, long totalItems, int totalPages) {

    static AccountPage of(Page<AppUser> found) {
        return new AccountPage(found.map(AccountResponse::of).getContent(), found.getNumber(), found.getSize(),
                found.getTotalElements(), found.getTotalPages());
    }
}
