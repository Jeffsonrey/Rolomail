package com.rolomail.account;

import java.time.Instant;
import java.util.List;

/** One account with its company name and its audit history, for the Administrator's account page (ROL-16). */
public record AccountDetails(Long id, String name, String email, Role role, boolean active, Long clientId,
        String companyName, List<HistoryLine> history) {

    static AccountDetails of(AppUser user, String companyName, List<HistoryLine> history) {
        return new AccountDetails(user.getId(), user.getName(), user.getEmail(), user.getRole(), user.isActive(),
                user.getClientId(), companyName, history);
    }

    /**
     * Who did what and when. {@code details} is the text kept in the audit log; {@code changes} is the same thing
     * split up so the screen can show it in the reader's language (ROL-49). See {@link AccountHistory}.
     */
    public record HistoryLine(Instant occurredAt, String actorEmail, String action, String details,
            List<Change> changes) {
    }

    /**
     * One changed field: {@code name}, {@code role} (the role code, for example SALES_REPRESENTATIVE) or
     * {@code company} (the company name). {@code from} is null for a new account or when there was no company.
     */
    public record Change(String field, String from, String to) {
    }
}
