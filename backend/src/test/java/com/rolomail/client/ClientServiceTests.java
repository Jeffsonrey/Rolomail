package com.rolomail.client;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.rolomail.account.AppUserRepository;
import com.rolomail.account.CompanyPerson;
import com.rolomail.account.Role;
import com.rolomail.account.SignedInAccount;
import com.rolomail.order.OrderHistoryService;
import com.rolomail.order.OrderStatus;
import com.rolomail.order.OrderSummary;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.test.util.ReflectionTestUtils;

class ClientServiceTests {

    private final ClientRepository repository = mock(ClientRepository.class);
    private final AppUserRepository users = mock(AppUserRepository.class);
    private final GeocodingClient geocodingClient = mock(GeocodingClient.class);
    private final OrderHistoryService orderHistory = mock(OrderHistoryService.class);
    private final ClientService service = new ClientService(repository, users, geocodingClient,
            mock(PlatformTransactionManager.class), orderHistory);

    @Test
    void detailCombinesClientInformationAndCompanyOrderHistory() {
        existingClient(coordinates().latitude(), coordinates().longitude());
        var summary = new OrderSummary(12L, "ORD-2026-012", OrderStatus.SUBMITTED, Instant.EPOCH, Instant.EPOCH);
        when(orderHistory.forClient(7L)).thenReturn(List.of(summary));

        var response = service.get(7L);

        assertThat(response.client().companyName()).isEqualTo("Example Company");
        assertThat(response.client().geocodingWarning()).isFalse();
        assertThat(response.orders()).containsExactly(summary);
    }

    @Test
    void missingClientDoesNotLoadOrderHistory() {
        assertThatThrownBy(() -> service.get(404L)).isInstanceOf(ClientNotFoundException.class);
        verify(orderHistory, never()).forClient(any());
    }

    @Test
    void clientWithNoOrdersHasEmptyHistoryAndKeepsTheGeocodingWarning() {
        existingClient(null, null);
        when(orderHistory.forClient(7L)).thenReturn(List.of());

        var response = service.get(7L);

        assertThat(response.orders()).isEmpty();
        assertThat(response.client().geocodingWarning()).isTrue();
    }

    @Test
    void createsNegotiatedClientsWithTheSelectedLevelAndDefaultCredit() {
        when(geocodingClient.findCoordinates(any())).thenReturn(Optional.empty());
        when(repository.saveAndFlush(any(Client.class))).thenAnswer(invocation -> invocation.getArgument(0));

        var request = new ClientRequest("Example Company", "Jordan Lee", "contact@example.ca", "450-555-0100",
                "100 Main Street", "Longueuil", "QC", "J4K 2V1", null, null, PriceLevel.NEGOTIATED);
        var response = service.create(request);

        assertThat(response.priceLevel()).isEqualTo(PriceLevel.NEGOTIATED);
        assertThat(response.approvedCredit()).isZero();
    }

    @Test
    void keepsStandardAsTheDefaultWhenCreatingAClientWithoutAPriceLevel() {
        when(geocodingClient.findCoordinates(any())).thenReturn(Optional.empty());
        when(repository.saveAndFlush(any(Client.class))).thenAnswer(invocation -> invocation.getArgument(0));

        var response = service.create(request());

        assertThat(response.priceLevel()).isEqualTo(PriceLevel.STANDARD);
        assertThat(response.approvedCredit()).isNull();
    }

    @Test
    void listsPeopleLinkedToTheClient() {
        var person = new CompanyPerson("Jordan Lee", "jordan@example.ca");
        when(repository.existsById(7L)).thenReturn(true);
        when(users.findByClientIdAndActiveTrueOrderByNameAscEmailAsc(7L)).thenReturn(List.of(person));

        assertThat(service.listCompanyPeople(7L)).containsExactly(person);
    }

    @Test
    void returnsAnEmptyListForAClientWithoutAccounts() {
        when(repository.existsById(7L)).thenReturn(true);
        when(users.findByClientIdAndActiveTrueOrderByNameAscEmailAsc(7L)).thenReturn(List.of());

        assertThat(service.listCompanyPeople(7L)).isEmpty();
    }

    @Test
    void rejectsAnUnknownClient() {
        assertThatThrownBy(() -> service.listCompanyPeople(7L))
                .isInstanceOf(ClientNotFoundException.class);
        verify(users, never()).findByClientIdAndActiveTrueOrderByNameAscEmailAsc(7L);
    }

    @Test
    void translatesEmailIndexRaceToDuplicateEmailError() {
        when(repository.existsByContactInformation_EmailIgnoreCase("contact@example.ca")).thenReturn(false);
        when(geocodingClient.findCoordinates(any())).thenReturn(Optional.empty());
        when(repository.saveAndFlush(any(Client.class)))
                .thenThrow(new DataIntegrityViolationException("uq_contact_information_email_lower"));

        assertThatThrownBy(() -> service.create(request()))
                .isInstanceOf(DuplicateClientEmailException.class);
    }

    @Test
    void rethrowsOtherDatabaseIntegrityErrors() {
        when(repository.existsByContactInformation_EmailIgnoreCase("contact@example.ca")).thenReturn(false);
        when(geocodingClient.findCoordinates(any())).thenReturn(Optional.empty());
        when(repository.saveAndFlush(any(Client.class)))
                .thenThrow(new DataIntegrityViolationException("a different constraint failed"));

        assertThatThrownBy(() -> service.create(request()))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("a different constraint failed");
    }

    @Test
    void rejectsAnEmailAlreadyUsedBeforeLookingUpCoordinates() {
        when(repository.existsByContactInformation_EmailIgnoreCase("contact@example.ca")).thenReturn(true);

        assertThatThrownBy(() -> service.create(request()))
                .isInstanceOf(DuplicateClientEmailException.class);
        verify(geocodingClient, never()).findCoordinates(any());
        verify(repository, never()).saveAndFlush(any());
    }

    @Test
    void preservesTheUnitWhenCreatingAClientWithCoordinates() {
        when(geocodingClient.findCoordinates(any())).thenReturn(Optional.of(coordinates()));
        when(repository.saveAndFlush(any(Client.class))).thenAnswer(invocation -> invocation.getArgument(0));

        ClientResponse response = service.create(request("825 rue Saint-Laurent Ouest, local 71"));

        assertThat(response.street()).isEqualTo("825 rue Saint-Laurent Ouest, local 71");
        assertThat(response.latitude()).isEqualTo(coordinates().latitude());
        assertThat(response.longitude()).isEqualTo(coordinates().longitude());
        assertThat(response.geocodingWarning()).isFalse();
    }

    @ParameterizedTest
    @CsvSource(value = {"null, null", "45.5, null", "null, -73.5"}, nullValues = "null")
    void retriesAnUnchangedAddressWhenEitherCoordinateIsMissing(BigDecimal latitude, BigDecimal longitude) {
        Client client = existingClient(latitude, longitude);
        when(geocodingClient.findCoordinates(any())).thenReturn(Optional.of(coordinates()));

        ClientResponse response = service.update(7L, request());

        verify(geocodingClient).findCoordinates(any());
        assertThat(response.latitude()).isEqualTo(coordinates().latitude());
        assertThat(response.longitude()).isEqualTo(coordinates().longitude());
        assertThat(response.geocodingWarning()).isFalse();
        assertThat(client.getContactInformation().getLatitude()).isEqualTo(coordinates().latitude());
    }

    @Test
    void retriesOnEachSaveUntilCoordinatesAreFound() {
        existingClient(null, null);
        when(geocodingClient.findCoordinates(any()))
                .thenReturn(Optional.empty(), Optional.of(coordinates()));

        assertThat(service.update(7L, request()).geocodingWarning()).isTrue();
        assertThat(service.update(7L, request()).geocodingWarning()).isFalse();

        verify(geocodingClient, times(2)).findCoordinates(any());
    }

    @Test
    void reusesCoordinatesForAnUnchangedAddress() {
        existingClient(coordinates().latitude(), coordinates().longitude());

        ClientResponse response = service.update(7L, request());

        verify(geocodingClient, never()).findCoordinates(any());
        assertThat(response.latitude()).isEqualTo(coordinates().latitude());
        assertThat(response.longitude()).isEqualTo(coordinates().longitude());
    }

    @Test
    void replacesCoordinatesWhenTheAddressChanges() {
        existingClient(new BigDecimal("46.0"), new BigDecimal("-74.0"));
        when(geocodingClient.findCoordinates(any())).thenReturn(Optional.of(coordinates()));

        ClientResponse response = service.update(7L, request("200 Main Street, suite 71"));

        verify(geocodingClient).findCoordinates(any());
        assertThat(response.street()).isEqualTo("200 Main Street, suite 71");
        assertThat(response.latitude()).isEqualTo(coordinates().latitude());
        assertThat(response.longitude()).isEqualTo(coordinates().longitude());
    }

    private Client existingClient(BigDecimal latitude, BigDecimal longitude) {
        var contact = new ContactInformation("contact@example.ca", "450-555-0100", "100 Main Street",
                "Longueuil", "QC", "J4K 2V1", latitude, longitude);
        var client = new Client("Example Company", "Jordan Lee", null, null, contact);
        when(repository.findById(7L)).thenReturn(Optional.of(client));
        when(repository.findForUpdate(7L)).thenReturn(Optional.of(client));
        when(repository.saveAndFlush(any(Client.class))).thenAnswer(invocation -> invocation.getArgument(0));
        return client;
    }

    @Test
    void selfServiceUsesAccountCompanyAndKeepsCommercialTerms() {
        Client client = existingClient(coordinates().latitude(), coordinates().longitude());
        client.updatePricing(PriceLevel.NEGOTIATED, new BigDecimal("123.45"));
        var account = new SignedInAccount(99L, "Person", "person@example.ca", Role.BUSINESS_CLIENT, 7L, null);
        var request = new CompanyContactRequest(7L, "0:0", "New Contact", "CONTACT@example.ca", "450-555-0200",
                "100 Main Street", "Longueuil", "qc", "j4k2v1");

        var response = service.updateOwnContact(account, request);

        verify(repository).findForUpdate(7L);
        verify(geocodingClient, never()).findCoordinates(any());
        assertThat(response.companyName()).isEqualTo("Example Company");
        assertThat(response.contactName()).isEqualTo("New Contact");
        assertThat(response.email()).isEqualTo("contact@example.ca");
        assertThat(client.getPriceLevel()).isEqualTo(PriceLevel.NEGOTIATED);
        assertThat(client.getApprovedCredit()).isEqualByComparingTo("123.45");
        assertThat(client.getContactInformation().getLatitude()).isEqualTo(coordinates().latitude());
    }

    @Test
    void unlinkedClientCannotReadOrUpdateContact() {
        var account = new SignedInAccount(99L, "Person", "person@example.ca", Role.BUSINESS_CLIENT, null, null);
        assertThatThrownBy(() -> service.getOwnContact(account)).isInstanceOf(CompanyNotLinkedException.class);
        assertThatThrownBy(() -> service.updateOwnContact(account, null)).isInstanceOf(CompanyNotLinkedException.class);
        verify(repository, never()).findById(any());
        verify(geocodingClient, never()).findCoordinates(any());
    }

    @Test
    void rejectsAContactChangedWhileTheAddressLookupWasRunning() {
        Client client = existingClient(coordinates().latitude(), coordinates().longitude());
        when(geocodingClient.findCoordinates(any())).thenAnswer(invocation -> {
            ReflectionTestUtils.setField(client.getContactInformation(), "version", 1L);
            return Optional.of(coordinates());
        });
        var account = new SignedInAccount(99L, "Person", "person@example.ca", Role.BUSINESS_CLIENT, 7L, null);
        var request = new CompanyContactRequest(7L, "0:0", "New Contact", "contact@example.ca", "450-555-0200",
                "200 Main Street", "Longueuil", "QC", "J4K 2V1");
        assertThatThrownBy(() -> service.updateOwnContact(account, request))
                .isInstanceOf(CompanyContactConflictException.class);
        verify(repository, never()).saveAndFlush(any());
        assertThat(client.getContactInformation().getStreet()).isEqualTo("100 Main Street");
    }

    private Coordinates coordinates() {
        return new Coordinates(new BigDecimal("45.5"), new BigDecimal("-73.5"));
    }

    private ClientRequest request() {
        return request("100 Main Street");
    }

    private ClientRequest request(String street) {
        return new ClientRequest("Example Company", "Jordan Lee", "contact@example.ca", "450-555-0100",
                street, "Longueuil", "QC", "J4K 2V1", null, null, null);
    }
}
