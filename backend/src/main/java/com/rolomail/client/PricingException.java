package com.rolomail.client;

import java.util.Map;
import org.springframework.http.HttpStatus;

class PricingException extends RuntimeException {

    private final HttpStatus status;
    private final ClientApiError error;

    PricingException(HttpStatus status, String code, Map<String, String> fieldErrors) {
        super(code);
        this.status = status;
        this.error = new ClientApiError(code, fieldErrors);
    }

    HttpStatus status() { return status; }
    ClientApiError error() { return error; }
}
