package com.rolomail.account;

import com.rolomail.account.AccountDetails.Change;
import com.rolomail.audit.AuditLog;
import com.rolomail.client.Client;
import com.rolomail.client.ClientRepository;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.stream.Collectors;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class AccountService {

    static final String ACCOUNT_CREATED = "ACCOUNT_CREATED";
    static final String ACCOUNT_UPDATED = "ACCOUNT_UPDATED";
    static final String ACCOUNT_DEACTIVATED = "ACCOUNT_DEACTIVATED";
    static final String ACCOUNT_REACTIVATED = "ACCOUNT_REACTIVATED";
    static final String ACCOUNT = "ACCOUNT";
    static final int MAX_PAGE_SIZE = 100;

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
        var clientId = companyOf(request.role(), request.clientId());
        if (users.existsByEmailIgnoreCase(email)) {
            throw new DuplicateEmailException();
        }
        var user = users.save(new AppUser(request.name().trim(), email, request.role(), true, clientId));
        auth0.create(user.getName(), email).ifPresent(user::linkAuth0Id);
        var changes = new ArrayList<Change>();
        changes.add(new Change(AccountHistory.ROLE, null, request.role().name()));
        if (clientId != null) {
            changes.add(new Change(AccountHistory.CLIENT_ID, null, clientId.toString()));
        }
        audit.record(administrator.id(), administrator.email(), ACCOUNT_CREATED, ACCOUNT, user.getId(),
                AccountHistory.write(changes));
        return AccountResponse.of(user);
    }

    /**
     * One page of the accounts that match the filters, by name (ROL-49). Deactivated people stay listed unless the
     * status filter leaves them out, so their history can still be read. {@code page} starts at 0; {@code size} is
     * kept between 1 and {@value #MAX_PAGE_SIZE}.
     */
    @Transactional(readOnly = true)
    AccountPage search(AccountSearch filters, int page, int size) {
        var request = PageRequest.of(Math.max(page, 0), Math.clamp(size, 1, MAX_PAGE_SIZE), Sort.by("name", "id"));
        return AccountPage.of(users.findAll(filters.toSpecification(), request));
    }

    @Transactional(readOnly = true)
    AccountDetails findById(Long id) {
        return details(find(id));
    }

    /**
     * Changes the name and the role (ROL-16, second criterion). The new role applies on the person's next request,
     * because the role is read from the database each time. Only real changes are written to the audit log.
     */
    @Transactional
    AccountDetails update(Long id, UpdateAccountRequest request, SignedInAccount administrator) {
        var user = find(id);
        var name = request.name().trim();
        var clientId = companyOf(request.role(), request.clientId());
        if (user.getId().equals(administrator.id()) && request.role() != user.getRole()) {
            throw new OwnAccountException();
        }
        var changes = new ArrayList<Change>();
        if (!name.equals(user.getName())) {
            changes.add(new Change(AccountHistory.NAME, user.getName(), name));
        }
        if (request.role() != user.getRole()) {
            changes.add(new Change(AccountHistory.ROLE, user.getRole().name(), request.role().name()));
        }
        if (!Objects.equals(clientId, user.getClientId())) {
            changes.add(new Change(AccountHistory.CLIENT_ID, idText(user.getClientId()), idText(clientId)));
        }
        if (!changes.isEmpty()) {
            user.update(name, request.role(), clientId);
            audit.record(administrator.id(), administrator.email(), ACCOUNT_UPDATED, ACCOUNT, user.getId(),
                    AccountHistory.write(changes));
        }
        return details(user);
    }

    /**
     * Deactivates or reactivates (ROL-16, first criterion). Nothing is deleted: the account, its history and what it
     * did stay. A deactivated person is refused on their next request (see {@link AccountLookup}).
     */
    @Transactional
    AccountDetails setActive(Long id, boolean active, SignedInAccount administrator) {
        var user = find(id);
        if (user.getId().equals(administrator.id()) && !active) {
            throw new OwnAccountException();
        }
        if (user.isActive() != active) {
            user.setActive(active);
            audit.record(administrator.id(), administrator.email(), active ? ACCOUNT_REACTIVATED : ACCOUNT_DEACTIVATED,
                    ACCOUNT, user.getId(), null);
        }
        return details(user);
    }

    /** The companies a Business Client account can be linked to, by name. */
    @Transactional(readOnly = true)
    List<CompanyOption> companies() {
        return clients.findAllByOrderByCompanyNameAsc().stream()
                .map(client -> new CompanyOption(client.getId(), client.getCompanyName()))
                .toList();
    }

    /** A Business Client needs an existing company; the other roles never have one, whatever was sent. */
    private Long companyOf(Role role, Long clientId) {
        if (role != Role.BUSINESS_CLIENT) {
            return null;
        }
        if (clientId == null || !clients.existsById(clientId)) {
            throw new CompanyRequiredException();
        }
        return clientId;
    }

    private static String idText(Long id) {
        return id == null ? null : id.toString();
    }

    private AppUser find(Long id) {
        return users.findById(id).orElseThrow(AccountNotFoundException::new);
    }

    private AccountDetails details(AppUser user) {
        var companyName = user.getClientId() == null ? null
                : clients.findById(user.getClientId()).map(client -> client.getCompanyName()).orElse(null);
        var history = AccountHistory.lines(audit.historyOf(ACCOUNT, user.getId()), ids -> clients.findAllById(ids)
                .stream().collect(Collectors.toMap(Client::getId, Client::getCompanyName)));
        return AccountDetails.of(user, companyName, history);
    }
}
