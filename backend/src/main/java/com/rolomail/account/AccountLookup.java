package com.rolomail.account;

import java.util.Optional;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Finds the RoloMail account of a person Auth0 has signed in. */
@Service
public class AccountLookup {

    private final AppUserRepository users;

    public AccountLookup(AppUserRepository users) {
        this.users = users;
    }

    /**
     * By Auth0 id first. On the first sign-in the account only has an email (created by an administrator
     * or the dev seed), so it is found by email and the Auth0 id is saved. Returns empty when there is no
     * account, the account is deactivated, or the email already belongs to another Auth0 id.
     */
    @Transactional
    public Optional<SignedInAccount> findActiveAccount(String auth0Id, String email) {
        Optional<AppUser> user = users.findByAuth0Id(auth0Id);
        if (user.isEmpty() && email != null) {
            user = users.findByEmailIgnoreCase(email).filter(found -> found.getAuth0Id() == null);
            user.ifPresent(found -> found.linkAuth0Id(auth0Id));
        }
        return user.filter(AppUser::isActive).map(SignedInAccount::of);
    }
}
