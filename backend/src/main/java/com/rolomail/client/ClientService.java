package com.rolomail.client;

import java.math.BigDecimal;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ClientService {

    private final ClientRepository repository;
    private final GeocodingClient geocodingClient;

    public ClientService(ClientRepository repository, GeocodingClient geocodingClient) {
        this.repository = repository;
        this.geocodingClient = geocodingClient;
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

    @Transactional
    public ClientResponse create(ClientRequest request) {
        String email = normalizeEmail(request.email());
        ensureEmailIsUnique(email, null);
        ContactInformation contact = contactInformation(request, null);
        var coordinates = geocodingClient.findCoordinates(contact);
        coordinates.ifPresent(value -> contact.updateAddress(contact.getStreet(), contact.getCity(),
                contact.getProvince(), contact.getPostalCode(), value.latitude(), value.longitude()));
        Client client = new Client(clean(request.companyName()), clean(request.contactName()),
                cleanOptional(request.description()), request.approvedCredit(), contact);
        try {
            return ClientResponse.from(repository.saveAndFlush(client), coordinates.isEmpty());
        } catch (DataIntegrityViolationException exception) {
            if (isEmailConstraint(exception)) {
                throw new DuplicateClientEmailException();
            }
            throw exception;
        }
    }

    @Transactional
    public ClientResponse update(Long id, ClientRequest request) {
        Client client = findClient(id);
        String email = normalizeEmail(request.email());
        ensureEmailIsUnique(email, id);

        ContactInformation current = client.getContactInformation();
        boolean addressChanged = !Objects.equals(current.getStreet(), clean(request.street()))
                || !Objects.equals(current.getCity(), clean(request.city()))
                || !Objects.equals(current.getProvince(), request.province().trim().toUpperCase(Locale.ROOT))
                || !Objects.equals(current.getPostalCode(), normalizePostalCode(request.postalCode()));

        BigDecimal latitude = current.getLatitude();
        BigDecimal longitude = current.getLongitude();
        ContactInformation changedContact = contactInformation(request, addressChanged ? null : latitude,
                addressChanged ? null : longitude);
        boolean geocodingWarning = addressChanged;
        if (addressChanged) {
            var coordinates = geocodingClient.findCoordinates(changedContact);
            if (coordinates.isPresent()) {
                latitude = coordinates.get().latitude();
                longitude = coordinates.get().longitude();
                geocodingWarning = false;
            } else {
                latitude = null;
                longitude = null;
            }
        } else {
            geocodingWarning = latitude == null;
        }
        current.updateAddress(changedContact.getStreet(), changedContact.getCity(), changedContact.getProvince(),
                changedContact.getPostalCode(), latitude, longitude);
        // Email and phone are contact fields too; update them after the address comparison.
        current.updateEmailAndPhone(email, clean(request.phoneNumber()));
        client.update(clean(request.companyName()), clean(request.contactName()),
                cleanOptional(request.description()), request.approvedCredit(), current);
        try {
            return ClientResponse.from(repository.saveAndFlush(client), geocodingWarning);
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

    private ContactInformation contactInformation(ClientRequest request, BigDecimal latitude) {
        return contactInformation(request, latitude, null);
    }

    private ContactInformation contactInformation(ClientRequest request, BigDecimal latitude, BigDecimal longitude) {
        return new ContactInformation(normalizeEmail(request.email()), clean(request.phoneNumber()),
                clean(request.street()), clean(request.city()), request.province().trim().toUpperCase(Locale.ROOT),
                normalizePostalCode(request.postalCode()), latitude, longitude);
    }

    private String normalizeEmail(String email) {
        return clean(email).toLowerCase(Locale.ROOT);
    }

    private String normalizePostalCode(String postalCode) {
        String compact = clean(postalCode).replaceAll("\\s+", "").toUpperCase(Locale.ROOT);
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
