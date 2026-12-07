package com.rolomail.client;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

class ClientExceptionHandlerTests {

    private final ClientExceptionHandler handler = new ClientExceptionHandler();

    @Test
    void mapsDuplicateEmailToConflict() {
        var response = handler.duplicateEmail();

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(response.getBody().code()).isEqualTo("duplicateEmail");
    }

    @Test
    void mapsOtherDatabaseConstraintsToGenericConflict() {
        var response = handler.dataIntegrityViolation();

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(response.getBody().code()).isEqualTo("dataConflict");
        assertThat(response.getBody().fieldErrors()).isEmpty();
    }
}
