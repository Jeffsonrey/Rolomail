package com.rolomail.account;

/** Auth0 could not create the user. The account is not saved, so the Administrator can simply try again. */
public class Auth0UnavailableException extends RuntimeException {

    public Auth0UnavailableException(Throwable cause) {
        super("Auth0 could not create the user", cause);
    }
}
