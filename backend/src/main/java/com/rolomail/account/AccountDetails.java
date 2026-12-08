package com.rolomail.account;

import com.rolomail.audit.AuditEntry;
import java.time.Instant;
import java.util.List;

/** One account with its company name and its audit history, for the Administrator's account page (ROL-16). */
public record AccountDetails(Long id, String name, String email, Role role, boolean active, Long clientId,
        String companyName, List<HistoryLine> history) {

    static AccountDetails of(AppUser user, String companyName, List<AuditEntry> entries) {
        return new AccountDetails(user.getId(), user.getName(), user.getEmail(), user.getRole(), user.isActive(),
                user.getClientId(), companyName, entries.stream().map(HistoryLine::of).toList());
    }

    /** Who did what and when. The details are kept as written in the audit log. */
    public record HistoryLine(Instant occurredAt, String actorEmail, String action, String details) {

        static HistoryLine of(AuditEntry entry) {
            return new HistoryLine(entry.getOccurredAt(), entry.getActorEmail(), entry.getAction(), entry.getDetails());
        }
    }
}
