package com.rolomail.client;

public class ClientNotFoundException extends RuntimeException {
    public ClientNotFoundException(Long id) {
        super("Client " + id + " was not found.");
    }
}
