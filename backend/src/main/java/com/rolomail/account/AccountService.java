package com.rolomail.account;

import com.rolomail.audit.AuditLog;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class AccountService {

    static final String ACCOUNT_CREATED = "ACCOUNT_CREATED";
    static final String ACCOUNT = "ACCOUNT";

    private final AppUserRepository users;
    private final Auth0Users auth0;
    private final AuditLog audit;

    AccountService(AppUserRepository users, Auth0Users auth0, AuditLog audit) {
        this.users = users;
        this.auth0 = auth0;
        this.audit = audit;
    }

    /**
     * Saves the account first so a used email is refused before anything is created in Auth0, then creates the
     * Auth0 user and writes the audit line. If Auth0 fails, the whole transaction is rolled back.
     */
    @Transactional
    AccountResponse create(CreateAccountRequest request, SignedInAccount administrator) {
        var email = request.email().trim();
        if (users.existsByEmailIgnoreCase(email)) {
            throw new DuplicateEmailException();
        }
        var user = users.save(new AppUser(request.name().trim(), email, request.role(), true));
        auth0.create(user.getName(), email).ifPresent(user::linkAuth0Id);
        audit.record(administrator.id(), administrator.email(), ACCOUNT_CREATED, ACCOUNT, user.getId(),
                "role=" + request.role());
        return AccountResponse.of(user);
    }
}
