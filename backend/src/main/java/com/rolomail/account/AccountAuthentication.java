package com.rolomail.account;

import java.util.List;
import java.util.Optional;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.Jwt;

/**
 * A request with a valid Auth0 token. It carries the role of the account when the account is active;
 * without an active account it has no role, so every endpoint answers 403.
 */
public class AccountAuthentication extends AbstractAuthenticationToken {

    private final transient Jwt token;
    private final SignedInAccount account;

    AccountAuthentication(Jwt token, SignedInAccount account) {
        super(account == null ? List.of() : List.of(new SimpleGrantedAuthority(account.role().authority())));
        this.token = token;
        this.account = account;
        setAuthenticated(true);
    }

    public Optional<SignedInAccount> account() {
        return Optional.ofNullable(account);
    }

    @Override
    public Object getPrincipal() {
        return account;
    }

    @Override
    public Object getCredentials() {
        return token;
    }

    /** The Auth0 id, also for a deactivated account (used in logs). */
    @Override
    public String getName() {
        return token.getSubject();
    }
}
