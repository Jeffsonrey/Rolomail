package com.rolomail.order;

import java.util.Map;

/** A needs sheet line the server refuses (ROL-74): one reason per wrong field, which the app turns into messages. */
final class InvalidItemException extends RuntimeException {

    private final transient Map<String, String> fieldErrors;

    InvalidItemException(Map<String, String> fieldErrors) {
        this.fieldErrors = fieldErrors;
    }

    Map<String, String> fieldErrors() {
        return fieldErrors;
    }
}
