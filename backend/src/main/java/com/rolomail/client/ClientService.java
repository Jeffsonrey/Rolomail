package com.rolomail.client;

import com.rolomail.account.AppUserRepository;
import com.rolomail.account.CompanyPerson;
import com.rolomail.account.SignedInAccount;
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
    private final TransactionTemplate transaction;

    public ClientService(ClientRepository repository, AppUserRepository users, GeocodingClient geocodingClient,
                         PlatformTransactionManager transactionManager) {
        this.repository = repository;
        this.users = users;
        this.geocodingClient = geocodingClient;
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
    public ClientResponse get(Long id) {
        Client client = findClient(id);
        return ClientResponse.from(client, client.getContactInformation().getLatitude() == null);
    }

    @Transactional(readOnly = true)
    public ClientResponse getOwnContact(SignedInAccount account) {
        return get(ownCompanyId(account));
    }

    public ClientResponse updateOwnContact(SignedInAccount account, CompanyContactRequest request) {
        Long id = ownCompanyId(account);
        findClient(id);
        ContactInformation requested = contactInformation(request.email(), request.phoneNumber(), request.street(),
                request.city(), request.province(), request.postalCode());
        ensureEmailIsUnique(requested.getEmail(), id);
        // UC-05 refreshes coordinates on save, including a retry after an earlier lookup failure.
        // The remote lookup runs before taking the database lock, as in the sales update flow.
        geocode(requested);
        return transaction.execute(status -> {
            Client client = repository.findForUpdate(id).orElseThrow(() -> new ClientNotFoundException(id));
            ContactInformation current = client.getContactInformation();
            setAddress(current, requested, requested.getLatitude(), requested.getLongitude());
            current.updateEmailAndPhone(requested.getEmail(), requested.getPhoneNumber());
            client.update(client.getCompanyName(), clean(request.contactName()), client.getDescription(),
                    client.getApprovedCredit(), current);
            return save(client);
        });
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
        if (sameAddress(previous, requested) && hasCoordinates(previous)) {
            setAddress(requested, requested, previous.getLatitude(), previous.getLongitude());
        } else {
            geocode(requested);
        }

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
        try {
            Client saved = repository.saveAndFlush(client);
            return ClientResponse.from(saved, saved.getContactInformation().getLatitude() == null);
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
