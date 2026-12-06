package com.rolomail.client;

public class DuplicateClientEmailException extends RuntimeException {
    public DuplicateClientEmailException() {
        super("A client already uses this email address.");
    }
}
