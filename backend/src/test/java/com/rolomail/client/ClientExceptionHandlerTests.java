package com.rolomail.client;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;

class ClientExceptionHandlerTests {

    private final ClientExceptionHandler handler = new ClientExceptionHandler();

    @Test
    void mapsUniqueEmailConstraintToDuplicateEmailResponse() {
        var response = handler.dataIntegrityViolation(
                new DataIntegrityViolationException("constraint uq_contact_information_email_lower"));

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(response.getBody().code()).isEqualTo("duplicateEmail");
    }

    @Test
    void mapsOtherDatabaseConstraintsToGenericConflict() {
        var response = handler.dataIntegrityViolation(new DataIntegrityViolationException("other constraint"));

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(response.getBody().code()).isEqualTo("dataConflict");
        assertThat(response.getBody().fieldErrors()).isEmpty();
    }
}
