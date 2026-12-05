package com.rolomail.account;

import java.util.Optional;

/** Creates the Auth0 user of a new RoloMail account, so the person can set a password and sign in. */
public interface Auth0Users {

    /**
     * Returns the Auth0 id of the user created, or empty when Auth0 already knows the email or is not configured.
     * Either way the first sign-in links the account by its email (ROL-12, {@link AccountLookup}).
     *
     * @throws Auth0UnavailableException when Auth0 cannot be reached or refuses the request
     */
    Optional<String> create(String name, String email);
}
