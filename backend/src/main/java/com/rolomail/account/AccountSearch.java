package com.rolomail.account;

import jakarta.persistence.criteria.Predicate;
import java.util.ArrayList;
import java.util.Locale;
import org.springframework.data.jpa.domain.Specification;

/**
 * The filters of the Administrator's account list (ROL-49). Every filter is optional; together they must all match.
 *
 * @param search part of the name or the email, any capitals
 * @param role   only this role
 * @param active only active (true) or only deactivated (false) accounts
 */
record AccountSearch(String search, Role role, Boolean active) {

    Specification<AppUser> toSpecification() {
        return (root, query, builder) -> {
            var conditions = new ArrayList<Predicate>();
            var text = search == null ? "" : search.trim();
            if (!text.isEmpty()) {
                var pattern = "%" + escapeLike(text.toLowerCase(Locale.ROOT)) + "%";
                conditions.add(builder.or(
                        builder.like(builder.lower(root.get("name")), pattern, '\\'),
                        builder.like(builder.lower(root.get("email")), pattern, '\\')));
            }
            if (role != null) {
                conditions.add(builder.equal(root.get("role"), role));
            }
            if (active != null) {
                conditions.add(builder.equal(root.get("active"), active));
            }
            return builder.and(conditions.toArray(Predicate[]::new));
        };
    }

    /** A typed % or _ is searched as itself, not as a wildcard. */
    private static String escapeLike(String value) {
        return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }
}
