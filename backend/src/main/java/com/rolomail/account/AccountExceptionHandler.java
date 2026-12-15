package com.rolomail.account;

import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

/** Error codes the Angular form turns into messages, same shape as the product API. */
@RestControllerAdvice(assignableTypes = {AccountController.class, MeController.class, AccountRequestController.class})
class AccountExceptionHandler {

    @ExceptionHandler(DuplicateEmailException.class)
    ResponseEntity<ApiError> duplicateEmail() {
        return ResponseEntity.status(HttpStatus.CONFLICT).body(new ApiError("duplicate_email", Map.of()));
    }

    /** Two administrators saving the same email at once: the unique index refuses the second one. */
    @ExceptionHandler(DataIntegrityViolationException.class)
    ResponseEntity<ApiError> constraintViolation(DataIntegrityViolationException exception) {
        var causeMessage = String.valueOf(exception.getMostSpecificCause().getMessage());
        if (causeMessage.contains("app_user_email_unique")) {
            return duplicateEmail();
        }
        throw exception;
    }

    @ExceptionHandler(AccountNotFoundException.class)
    ResponseEntity<ApiError> notFound() {
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(new ApiError("account_not_found", Map.of()));
    }

    @ExceptionHandler(OwnAccountException.class)
    ResponseEntity<ApiError> ownAccount() {
        return ResponseEntity.status(HttpStatus.CONFLICT).body(new ApiError("own_account", Map.of()));
    }

    @ExceptionHandler(CompanyRequiredException.class)
    ResponseEntity<ApiError> companyRequired() {
        return ResponseEntity.badRequest()
                .body(new ApiError("invalid_request", Map.of("clientId", "Choose a company.")));
    }

    @ExceptionHandler(Auth0UnavailableException.class)
    ResponseEntity<ApiError> auth0Unavailable() {
        return ResponseEntity.status(HttpStatus.BAD_GATEWAY).body(new ApiError("auth0_unavailable", Map.of()));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    ResponseEntity<ApiError> invalidRequest(MethodArgumentNotValidException exception) {
        Map<String, String> fieldErrors = new LinkedHashMap<>();
        exception.getBindingResult().getFieldErrors().forEach(error ->
                fieldErrors.putIfAbsent(error.getField(), error.getDefaultMessage()));
        return ResponseEntity.badRequest().body(new ApiError("invalid_request", fieldErrors));
    }

    /** A filter of the account list with a value it does not know, for example role=OWNER. */
    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    ResponseEntity<ApiError> invalidParameter(MethodArgumentTypeMismatchException exception) {
        return ResponseEntity.badRequest()
                .body(new ApiError("invalid_request", Map.of(exception.getName(), "Invalid value.")));
    }

    record ApiError(String code, Map<String, String> fieldErrors) {}
}
