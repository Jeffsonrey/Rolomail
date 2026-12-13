package com.rolomail.account;

import com.rolomail.account.AccountDetails.Change;
import com.rolomail.account.AccountDetails.HistoryLine;
import com.rolomail.audit.AuditEntry;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/**
 * Turns the audit lines of an account into changes the screen can translate (ROL-49): the field, the old value and
 * the new value, with company names instead of their numbers.
 *
 * <p>New lines are written by {@link #write} as a JSON list, for example
 * {@code [{"field":"name","from":"Old","to":"New"},{"field":"clientId","from":null,"to":"4"}]}, so a name can hold any
 * text without being mistaken for another change. Lines written before ROL-49 are plain text and still read:
 * <ul>
 *   <li>created: {@code role=BUSINESS_CLIENT, clientId=3}</li>
 *   <li>updated: {@code name: Old -> New, role: OLD -> NEW, clientId: 3 -> 4} (only the parts that changed)</li>
 * </ul>
 * A line in any other shape keeps its raw details and gets no changes.
 */
final class AccountHistory {

    static final String NAME = "name";
    static final String ROLE = "role";
    static final String COMPANY = "company";

    /** The field as written in the audit log: the company id, shown as the company name. */
    static final String CLIENT_ID = "clientId";
    private static final String ARROW = " -> ";
    private static final Pattern UPDATED_PARTS = Pattern.compile(", (?=(?:name|role|clientId): )");
    private static final Pattern CREATED_PARTS = Pattern.compile(", (?=clientId=)");
    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final TypeReference<List<Change>> CHANGES = new TypeReference<>() {
    };

    private AccountHistory() {
    }

    /**
     * @param companyNames finds the names of the companies the lines point to, by id; a company that no longer
     *                     exists is shown as {@code #<id>}
     */
    static List<HistoryLine> lines(List<AuditEntry> entries, Function<Set<Long>, Map<Long, String>> companyNames) {
        var parsed = entries.stream().map(entry -> parse(entry.getAction(), entry.getDetails())).toList();
        var ids = parsed.stream().flatMap(Collection::stream)
                .filter(change -> CLIENT_ID.equals(change.field()))
                .flatMap(change -> Stream.of(change.from(), change.to()))
                .filter(Objects::nonNull)
                .map(Long::valueOf)
                .collect(Collectors.toSet());
        var names = ids.isEmpty() ? Map.<Long, String>of() : companyNames.apply(ids);
        var lines = new ArrayList<HistoryLine>();
        for (int i = 0; i < entries.size(); i++) {
            var entry = entries.get(i);
            var changes = parsed.get(i).stream().map(change -> named(change, names)).toList();
            lines.add(new HistoryLine(entry.getOccurredAt(), entry.getActorEmail(), entry.getAction(),
                    entry.getDetails(), changes));
        }
        return lines;
    }

    /** The details of a new audit line: the changes as JSON, company ids as text. */
    static String write(List<Change> changes) {
        return JSON.writeValueAsString(changes);
    }

    /** The changes written in one audit line, with company ids still as text. Empty when the shape is unknown. */
    static List<Change> parse(String action, String details) {
        if (details == null || details.isBlank()) {
            return List.of();
        }
        if (details.startsWith("[")) {
            return json(details);
        }
        try {
            return switch (action) {
                case AccountService.ACCOUNT_CREATED -> created(details);
                case AccountService.ACCOUNT_UPDATED -> updated(details);
                default -> List.of();
            };
        } catch (IllegalArgumentException unknownShape) {
            return List.of();
        }
    }

    private static List<Change> json(String details) {
        try {
            return JSON.readValue(details, CHANGES).stream()
                    .map(change -> new Change(field(change.field(), NAME, ROLE, CLIENT_ID),
                            value(change.field(), change.from()), value(change.field(), change.to())))
                    .toList();
        } catch (RuntimeException unknownShape) {
            return List.of();
        }
    }

    private static List<Change> created(String details) {
        var changes = new ArrayList<Change>();
        for (var part : CREATED_PARTS.split(details)) {
            var equals = part.indexOf('=');
            if (equals < 0) {
                throw new IllegalArgumentException(part);
            }
            var key = part.substring(0, equals);
            var value = part.substring(equals + 1);
            changes.add(new Change(field(key, ROLE, CLIENT_ID), null, value(key, value)));
        }
        return changes;
    }

    private static List<Change> updated(String details) {
        var changes = new ArrayList<Change>();
        for (var part : UPDATED_PARTS.split(details)) {
            var colon = part.indexOf(": ");
            var arrow = part.indexOf(ARROW, colon + 2);
            if (colon < 0 || arrow < 0) {
                throw new IllegalArgumentException(part);
            }
            var key = part.substring(0, colon);
            changes.add(new Change(field(key, NAME, ROLE, CLIENT_ID),
                    value(key, part.substring(colon + 2, arrow)), value(key, part.substring(arrow + ARROW.length()))));
        }
        return changes;
    }

    private static String field(String key, String... known) {
        for (var field : known) {
            if (field.equals(key)) {
                return field;
            }
        }
        throw new IllegalArgumentException(key);
    }

    /** "null" is how the old text wrote a missing company; a company id must be a number and a role must exist. */
    private static String value(String key, String value) {
        if (value == null) {
            return null;
        }
        if (CLIENT_ID.equals(key)) {
            if ("null".equals(value)) {
                return null;
            }
            Long.parseLong(value);
        }
        if (ROLE.equals(key)) {
            Role.valueOf(value);
        }
        return value;
    }

    private static Change named(Change change, Map<Long, String> names) {
        if (!CLIENT_ID.equals(change.field())) {
            return change;
        }
        return new Change(COMPANY, companyName(change.from(), names), companyName(change.to(), names));
    }

    private static String companyName(String id, Map<Long, String> names) {
        return id == null ? null : names.getOrDefault(Long.valueOf(id), "#" + id);
    }
}
