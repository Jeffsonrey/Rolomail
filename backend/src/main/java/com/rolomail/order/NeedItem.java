package com.rolomail.order;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * A line the client wants to add to the needs sheet (ROL-74), checked against the product before it is kept.
 * There is no embroidery place here on purpose: the place comes from the product (BR-20).
 */
record NeedItem(String size, String colour, int quantity, String notes) {

    static final int MAX_QUANTITY = 9999;
    static final int MAX_NOTES = 500;

    /**
     * Checks the request against the product and returns a clean line, or throws {@link InvalidItemException} with
     * one reason per wrong field: the size and colour must be the product's, the quantity a whole number from 1 to
     * 9999, the notes at most 500 characters.
     */
    static NeedItem checked(OrderableProduct product, String size, String colour, BigDecimal quantity, String notes) {
        var errors = new LinkedHashMap<String, String>();
        var cleanSize = trimmedOrNull(size);
        var cleanColour = trimmedOrNull(colour);
        var cleanNotes = trimmedOrNull(notes);

        if (cleanSize == null) {
            errors.put("size", "required");
        } else if (!product.sizes().contains(cleanSize)) {
            errors.put("size", "not_available");
        }

        if (cleanColour == null) {
            if (!product.colours().isEmpty()) {
                errors.put("colour", "required");
            }
        } else if (!product.colours().contains(cleanColour)) {
            errors.put("colour", "not_available");
        }

        var quantityError = quantityError(quantity);
        if (quantityError != null) {
            errors.put("quantity", quantityError);
        }

        if (cleanNotes != null && cleanNotes.length() > MAX_NOTES) {
            errors.put("notes", "too_long");
        }

        if (!errors.isEmpty()) {
            throw new InvalidItemException(Map.copyOf(errors));
        }
        return new NeedItem(cleanSize, cleanColour, quantity.intValueExact(), cleanNotes);
    }

    private static String quantityError(BigDecimal quantity) {
        if (quantity == null) {
            return "required";
        }
        if (quantity.signum() != 0 && quantity.stripTrailingZeros().scale() > 0) {
            return "whole_number";
        }
        if (quantity.compareTo(BigDecimal.ONE) < 0) {
            return "min";
        }
        if (quantity.compareTo(BigDecimal.valueOf(MAX_QUANTITY)) > 0) {
            return "max";
        }
        return null;
    }

    private static String trimmedOrNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
