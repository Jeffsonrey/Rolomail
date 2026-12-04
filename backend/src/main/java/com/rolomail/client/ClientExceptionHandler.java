package com.rolomail.client;

import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice(assignableTypes = ClientController.class)
public class ClientExceptionHandler {

    @ExceptionHandler(MethodArgumentNotValidException.class)
    ResponseEntity<ClientApiError> validationFailed(MethodArgumentNotValidException exception) {
        Map<String, String> errors = new LinkedHashMap<>();
        exception.getBindingResult().getFieldErrors()
                .forEach(error -> errors.putIfAbsent(error.getField(), error.getDefaultMessage()));
        return ResponseEntity.badRequest().body(new ClientApiError("validationFailed", errors));
    }

    @ExceptionHandler(DuplicateClientEmailException.class)
    ResponseEntity<ClientApiError> duplicateEmail() {
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(new ClientApiError("duplicateEmail", Map.of("email", "duplicateEmail")));
    }

    @ExceptionHandler(ClientNotFoundException.class)
    ResponseEntity<ClientApiError> clientNotFound() {
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(new ClientApiError("clientNotFound", Map.of()));
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    ResponseEntity<ClientApiError> dataIntegrityViolation(DataIntegrityViolationException exception) {
        if (hasEmailConstraint(exception)) {
            return duplicateEmail();
        }
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(new ClientApiError("dataConflict", Map.of()));
    }

    private boolean hasEmailConstraint(Throwable exception) {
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
