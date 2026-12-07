package com.rolomail.client;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.transaction.PlatformTransactionManager;

class ClientServiceTests {

    private final ClientRepository repository = mock(ClientRepository.class);
    private final GeocodingClient geocodingClient = mock(GeocodingClient.class);
    private final ClientService service = new ClientService(repository, geocodingClient,
            mock(PlatformTransactionManager.class));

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
                "100 Main Street", "Longueuil", "QC", "J4K 2V1", null, null);
    }
}
