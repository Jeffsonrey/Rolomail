package com.rolomail.billing;

import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/** Error codes the Angular app turns into messages, same shape as the order API. */
@RestControllerAdvice(assignableTypes = EstimateController.class)
class EstimateExceptionHandler {

    @ExceptionHandler(EstimateRefusedException.class)
    ResponseEntity<ApiError> refused(EstimateRefusedException refused) {
        return ResponseEntity.status(HttpStatus.CONFLICT).body(new ApiError(refused.code(), Map.of()));
    }

    @ExceptionHandler(EstimateNotFoundException.class)
    ResponseEntity<ApiError> notFound(EstimateNotFoundException notFound) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(new ApiError(notFound.code(), Map.of()));
    }

    record ApiError(String code, Map<String, String> fieldErrors) {}
}
