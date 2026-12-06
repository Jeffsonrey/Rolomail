package com.rolomail.account;

import com.rolomail.audit.AuditLog;
import com.rolomail.client.ClientRepository;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class AccountService {

    static final String ACCOUNT_CREATED = "ACCOUNT_CREATED";
    static final String ACCOUNT = "ACCOUNT";

    private final AppUserRepository users;
    private final ClientRepository clients;
    private final Auth0Users auth0;
    private final AuditLog audit;

    AccountService(AppUserRepository users, ClientRepository clients, Auth0Users auth0, AuditLog audit) {
        this.users = users;
        this.clients = clients;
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
        var clientId = companyOf(request);
        if (users.existsByEmailIgnoreCase(email)) {
            throw new DuplicateEmailException();
        }
        var user = users.save(new AppUser(request.name().trim(), email, request.role(), true, clientId));
        auth0.create(user.getName(), email).ifPresent(user::linkAuth0Id);
        var details = "role=" + request.role() + (clientId == null ? "" : ", clientId=" + clientId);
        audit.record(administrator.id(), administrator.email(), ACCOUNT_CREATED, ACCOUNT, user.getId(), details);
        return AccountResponse.of(user);
    }

    /** The companies a Business Client account can be linked to, by name. */
    @Transactional(readOnly = true)
    List<CompanyOption> companies() {
        return clients.findAllByOrderByCompanyNameAsc().stream()
                .map(client -> new CompanyOption(client.getId(), client.getCompanyName()))
                .toList();
    }

    /** A Business Client needs an existing company; the other roles never have one, whatever was sent. */
    private Long companyOf(CreateAccountRequest request) {
        if (request.role() != Role.BUSINESS_CLIENT) {
            return null;
        }
        if (request.clientId() == null || !clients.existsById(request.clientId())) {
            throw new CompanyRequiredException();
        }
        return request.clientId();
    }
}
