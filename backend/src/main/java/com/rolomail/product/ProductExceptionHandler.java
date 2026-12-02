package com.rolomail.product;

import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice(assignableTypes = ProductController.class)
class ProductExceptionHandler {

    @ExceptionHandler(DuplicateStyleNumberException.class)
    ResponseEntity<ApiError> duplicateStyleNumber() {
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(new ApiError("duplicate_style_number", Map.of()));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    ResponseEntity<ApiError> invalidRequest(MethodArgumentNotValidException exception) {
        Map<String, String> fieldErrors = new LinkedHashMap<>();
        exception.getBindingResult().getFieldErrors().forEach(error ->
                fieldErrors.putIfAbsent(error.getField(), error.getDefaultMessage()));
        return ResponseEntity.badRequest().body(new ApiError("invalid_request", fieldErrors));
    }

    record ApiError(String code, Map<String, String> fieldErrors) {}
}
