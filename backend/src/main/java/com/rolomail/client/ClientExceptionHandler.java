package com.rolomail.client;

import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice(assignableTypes = ClientController.class)
public class ClientExceptionHandler {

    @ExceptionHandler({CompanyContactConflictException.class, OptimisticLockingFailureException.class})
    ResponseEntity<ClientApiError> contactChanged() {
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(new ClientApiError("companyContactChanged", Map.of()));
    }

    @ExceptionHandler(CompanyNotLinkedException.class)
    ResponseEntity<ClientApiError> companyNotLinked() {
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(new ClientApiError("company_required", Map.of()));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    ResponseEntity<ClientApiError> validationFailed(MethodArgumentNotValidException exception) {
        Map<String, String> errors = new LinkedHashMap<>();
        exception.getBindingResult().getFieldErrors()
                .forEach(error -> errors.putIfAbsent(error.getField(), error.getDefaultMessage()));
        exception.getBindingResult().getFieldErrors().stream()
                .filter(error -> "DecimalMin".equals(error.getCode()))
                .forEach(error -> errors.put(error.getField(), error.getDefaultMessage()));
        return ResponseEntity.badRequest().body(new ClientApiError("validationFailed", errors));
    }

    @ExceptionHandler(PricingException.class)
    ResponseEntity<ClientApiError> pricingFailed(PricingException exception) {
        return ResponseEntity.status(exception.status()).body(exception.error());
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
    ResponseEntity<ClientApiError> dataIntegrityViolation() {
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(new ClientApiError("dataConflict", Map.of()));
    }
}
