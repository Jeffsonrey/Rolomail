package com.rolomail.account;

import org.springframework.core.convert.converter.Converter;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Component;

/** Turns a checked Auth0 token into a RoloMail authentication with the role from the database. */
@Component
public class AccountAuthenticationConverter implements Converter<Jwt, AccountAuthentication> {

    /** Added to the access token by the Auth0 post-login Action "Add email to access token". */
    public static final String EMAIL_CLAIM = "https://rolomail/email";

    private final AccountLookup lookup;

    public AccountAuthenticationConverter(AccountLookup lookup) {
        this.lookup = lookup;
    }

    @Override
    public AccountAuthentication convert(Jwt token) {
        var account = lookup.findActiveAccount(token.getSubject(), token.getClaimAsString(EMAIL_CLAIM));
        return new AccountAuthentication(token, account.orElse(null));
    }
}
