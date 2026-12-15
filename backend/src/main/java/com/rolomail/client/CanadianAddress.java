package com.rolomail.client;

import java.util.Locale;
import java.util.regex.Pattern;

final class CanadianAddress {
    static final String PROVINCE = "(?i:AB|BC|MB|NB|NL|NS|NT|NU|ON|PE|QC|SK|YT)";
    static final String POSTAL_CODE = "[A-Za-z]\\d[A-Za-z][ -]?\\d[A-Za-z]\\d";
    private static final Pattern POSTAL_SUFFIX = Pattern.compile(
            "(?:[, ]+(" + PROVINCE + "))?[, ]+(" + POSTAL_CODE + ")$");

    private CanadianAddress() {}

    static String normalizePostalCode(String postalCode) {
        String compact = postalCode.trim().replaceAll("[\\s-]+", "").toUpperCase(Locale.ROOT);
        return compact.substring(0, 3) + " " + compact.substring(3);
    }

    // Guest addresses are one line. Parse from the right so street numbers and units can contain commas.
    static ContactInformation forLookup(String address) {
        String line = address.strip();
        var suffix = POSTAL_SUFFIX.matcher(line);
        String province = "";
        String postalCode = "";
        if (suffix.find()) {
            province = suffix.group(1) == null ? "" : suffix.group(1).toUpperCase(Locale.ROOT);
            postalCode = normalizePostalCode(suffix.group(2));
            line = line.substring(0, suffix.start());
        }
        int separator = line.lastIndexOf(',');
        String street = separator < 0 ? line : line.substring(0, separator).strip();
        String city = separator < 0 ? "" : line.substring(separator + 1).strip();
        return new ContactInformation(null, null, street, city, province, postalCode, null, null);
    }
}
