package com.rolomail.client;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.rolomail.account.AppUserRepository;
import com.rolomail.account.CompanyPerson;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.transaction.PlatformTransactionManager;

class ClientServiceTests {

    private final ClientRepository repository = mock(ClientRepository.class);
    private final AppUserRepository users = mock(AppUserRepository.class);
    private final GeocodingClient geocodingClient = mock(GeocodingClient.class);
    private final ClientService service = new ClientService(repository, users, geocodingClient,
            mock(PlatformTransactionManager.class));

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

    private ClientRequest request() {
        return new ClientRequest("Example Company", "Jordan Lee", "contact@example.ca", "450-555-0100",
                "100 Main Street", "Longueuil", "QC", "J4K 2V1", null, null, null);
    }
}
