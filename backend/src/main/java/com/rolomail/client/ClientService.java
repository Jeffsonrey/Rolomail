package com.rolomail.client;

import com.rolomail.account.AppUserRepository;
import com.rolomail.account.CompanyPerson;
import com.rolomail.account.SignedInAccount;
import com.rolomail.order.OrderHistoryService;
import java.math.BigDecimal;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

@Service
public class ClientService {

    private final ClientRepository repository;
    private final AppUserRepository users;
    private final GeocodingClient geocodingClient;
    private final OrderHistoryService orderHistory;
    private final TransactionTemplate transaction;

    public ClientService(ClientRepository repository, AppUserRepository users, GeocodingClient geocodingClient,
                         PlatformTransactionManager transactionManager, OrderHistoryService orderHistory) {
        this.repository = repository;
        this.users = users;
        this.geocodingClient = geocodingClient;
        this.orderHistory = orderHistory;
        this.transaction = new TransactionTemplate(transactionManager);
    }

    @Transactional(readOnly = true)
    public List<ClientResponse> search(String search) {
        String normalizedSearch = search == null ? "" : search.trim();
        List<Client> matches = normalizedSearch.isEmpty()
                ? repository.findAllByOrderByCompanyNameAsc()
                : repository.findByCompanyNameContainingIgnoreCaseOrderByCompanyNameAsc(normalizedSearch);
        return matches.stream()
                .map(client -> ClientResponse.from(client, false))
                .toList();
    }

    @Transactional(readOnly = true)
    public ClientDetailResponse get(Long id) {
        Client client = findClient(id);
        return new ClientDetailResponse(
                ClientResponse.from(client, client.getContactInformation().getLatitude() == null),
                orderHistory.forClient(id));
    }

    @Transactional(readOnly = true)
    public CompanyContactResponse getOwnContact(SignedInAccount account) {
        return CompanyContactResponse.from(findClient(ownCompanyId(account)));
    }

    public CompanyContactResponse updateOwnContact(SignedInAccount account, CompanyContactRequest request) {
        Long id = ownCompanyId(account);
        if (!id.equals(request.expectedCompanyId())) throw new CompanyContactConflictException();
        Client previous = findClient(id);
        checkContactVersion(previous, request);
        ContactInformation requested = contactInformation(request.email(), request.phoneNumber(), request.street(),
                request.city(), request.province(), request.postalCode());
        ensureEmailIsUnique(requested.getEmail(), id);
        prepareCoordinates(previous.getContactInformation(), requested);
        return transaction.execute(status -> {
            Client client = repository.findForUpdate(id).orElseThrow(() -> new ClientNotFoundException(id));
            checkContactVersion(client, request);
            ContactInformation current = client.getContactInformation();
            setAddress(current, requested, requested.getLatitude(), requested.getLongitude());
            current.updateEmailAndPhone(requested.getEmail(), requested.getPhoneNumber());
            client.update(client.getCompanyName(), clean(request.contactName()), client.getDescription(),
                    client.getApprovedCredit(), current);
            return CompanyContactResponse.from(persist(client));
        });
    }

    private void checkContactVersion(Client client, CompanyContactRequest request) {
        if (!Objects.equals(client.getContactVersion(), request.expectedVersion())) {
            throw new CompanyContactConflictException();
        }
    }

    private Long ownCompanyId(SignedInAccount account) {
        if (!account.hasCompany()) throw new CompanyNotLinkedException();
        return account.clientId();
    }

    @Transactional(readOnly = true)
    public List<CompanyPerson> listCompanyPeople(Long id) {
        if (!repository.existsById(id)) {
            throw new ClientNotFoundException(id);
        }
        return users.findByClientIdAndActiveTrueOrderByNameAscEmailAsc(id);
    }

    public ClientResponse create(ClientRequest request) {
        ContactInformation contact = contactInformation(request);
        ensureEmailIsUnique(contact.getEmail(), null);
        geocode(contact);
        Client client = new Client(clean(request.companyName()), clean(request.contactName()),
                cleanOptional(request.description()), request.approvedCredit(), contact);
        client.updatePricing(request.priceLevel() == null ? PriceLevel.STANDARD : request.priceLevel(), null);
        return save(client);
    }

    public ClientResponse update(Long id, ClientRequest request) {
        ContactInformation previous = findClient(id).getContactInformation();
        ContactInformation requested = contactInformation(request);
        ensureEmailIsUnique(requested.getEmail(), id);
        prepareCoordinates(previous, requested);

        return transaction.execute(status -> {
            Client client = repository.findForUpdate(id).orElseThrow(() -> new ClientNotFoundException(id));
            ContactInformation current = client.getContactInformation();
            if (!sameAddress(current, requested) || !hasCoordinates(current)) {
                setAddress(current, requested, requested.getLatitude(), requested.getLongitude());
            }
            current.updateEmailAndPhone(requested.getEmail(), requested.getPhoneNumber());
            client.update(clean(request.companyName()), clean(request.contactName()),
                    cleanOptional(request.description()), request.approvedCredit(), current);
            if (request.priceLevel() != null) {
                client.updatePricing(request.priceLevel(), null);
            }
            return save(client);
        });
    }

    private ClientResponse save(Client client) {
        Client saved = persist(client);
        return ClientResponse.from(saved, saved.getContactInformation().getLatitude() == null);
    }

    private Client persist(Client client) {
        try {
            return repository.saveAndFlush(client);
        } catch (DataIntegrityViolationException exception) {
            if (isEmailConstraint(exception)) {
                throw new DuplicateClientEmailException();
            }
            throw exception;
        }
    }

    private Client findClient(Long id) {
        return repository.findById(id).orElseThrow(() -> new ClientNotFoundException(id));
    }

    private void ensureEmailIsUnique(String email, Long clientId) {
        boolean alreadyUsed = clientId == null
                ? repository.existsByContactInformation_EmailIgnoreCase(email)
                : repository.existsByContactInformation_EmailIgnoreCaseAndIdNot(email, clientId);
        if (alreadyUsed) {
            throw new DuplicateClientEmailException();
        }
    }

    private boolean sameAddress(ContactInformation current, ContactInformation requested) {
        return Objects.equals(current.getStreet(), requested.getStreet())
                && Objects.equals(current.getCity(), requested.getCity())
                && Objects.equals(current.getProvince(), requested.getProvince())
                && Objects.equals(current.getPostalCode(), requested.getPostalCode());
    }

    private boolean hasCoordinates(ContactInformation contact) {
        return contact.getLatitude() != null && contact.getLongitude() != null;
    }

    private void prepareCoordinates(ContactInformation previous, ContactInformation requested) {
        if (sameAddress(previous, requested) && hasCoordinates(previous)) {
            setAddress(requested, requested, previous.getLatitude(), previous.getLongitude());
        } else {
            // Remote lookup before the transaction; the locked version check rejects intervening edits.
            geocode(requested);
        }
    }

    private void geocode(ContactInformation contact) {
        geocodingClient.findCoordinates(contact).ifPresent(coordinates ->
                setAddress(contact, contact, coordinates.latitude(), coordinates.longitude()));
    }

    private void setAddress(ContactInformation target, ContactInformation address,
                            BigDecimal latitude, BigDecimal longitude) {
        target.updateAddress(address.getStreet(), address.getCity(), address.getProvince(), address.getPostalCode(),
                latitude, longitude);
    }

    private ContactInformation contactInformation(ClientRequest request) {
        return contactInformation(request.email(), request.phoneNumber(), request.street(), request.city(),
                request.province(), request.postalCode());
    }

    private ContactInformation contactInformation(String email, String phoneNumber, String street, String city,
                                                  String province, String postalCode) {
        return new ContactInformation(normalizeEmail(email), clean(phoneNumber), clean(street), clean(city),
                province.trim().toUpperCase(Locale.ROOT), normalizePostalCode(postalCode), null, null);
    }

    private String normalizeEmail(String email) {
        return clean(email).toLowerCase(Locale.ROOT);
    }

    private String normalizePostalCode(String postalCode) {
        String compact = clean(postalCode).replaceAll("[\\s-]+", "").toUpperCase(Locale.ROOT);
        return compact.substring(0, 3) + " " + compact.substring(3);
    }

    private String clean(String value) {
        return value.trim();
    }

    private String cleanOptional(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private boolean isEmailConstraint(DataIntegrityViolationException exception) {
        Throwable cause = exception;
        while (cause != null) {
            if (cause.getMessage() != null && cause.getMessage().contains("uq_contact_information_email_lower")) {
                return true;
            }
            cause = cause.getCause();
        }
        return false;
    }
}
