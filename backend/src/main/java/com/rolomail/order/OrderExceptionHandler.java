package com.rolomail.order;

import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/** Error codes the Angular app turns into messages, same shape as the account and product APIs. */
@RestControllerAdvice(assignableTypes = OrderController.class)
class OrderExceptionHandler {

    @ExceptionHandler(NoCompanyException.class)
    ResponseEntity<ApiError> noCompany() {
        return ResponseEntity.status(HttpStatus.CONFLICT).body(new ApiError("company_required", Map.of()));
    }

    /** Also for another company's order: 404 rather than 403, so the answer does not reveal that it exists. */
    @ExceptionHandler(OrderNotFoundException.class)
    ResponseEntity<ApiError> notFound() {
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(new ApiError("order_not_found", Map.of()));
    }

    /** BR-19: no store chosen, the order is refused (ROL-28, second criterion). */
    @ExceptionHandler(PickUpStoreRequiredException.class)
    ResponseEntity<ApiError> storeRequired() {
        return ResponseEntity.badRequest().body(new ApiError("store_required", Map.of("storeId", "required")));
    }

    @ExceptionHandler(StoreNotFoundException.class)
    ResponseEntity<ApiError> storeNotFound() {
        return ResponseEntity.badRequest().body(new ApiError("store_not_found", Map.of("storeId", "not_found")));
    }

    record ApiError(String code, Map<String, String> fieldErrors) {}
}
