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

    /** ROL-74: no product id, or no product with this id. */
    @ExceptionHandler(ProductNotFoundException.class)
    ResponseEntity<ApiError> productNotFound() {
        return ResponseEntity.badRequest().body(new ApiError("product_not_found", Map.of("productId", "not_found")));
    }

    /** BR-13: an inactive product is refused (ROL-74, third criterion). */
    @ExceptionHandler(ProductInactiveException.class)
    ResponseEntity<ApiError> productInactive() {
        return ResponseEntity.badRequest().body(new ApiError("product_inactive", Map.of("productId", "inactive")));
    }

    /** ROL-74: wrong size, colour, quantity or notes, one reason per field. */
    @ExceptionHandler(InvalidItemException.class)
    ResponseEntity<ApiError> invalidItem(InvalidItemException exception) {
        return ResponseEntity.badRequest().body(new ApiError("invalid_item", exception.fieldErrors()));
    }

    /** ROL-74, ROL-29: only a DRAFT can be changed; a placed order is locked. */
    @ExceptionHandler(OrderNotDraftException.class)
    ResponseEntity<ApiError> notDraft() {
        return ResponseEntity.status(HttpStatus.CONFLICT).body(new ApiError("order_not_draft", Map.of()));
    }

    /** BR-01: an order without items is refused (ROL-29, second criterion). */
    @ExceptionHandler(EmptyOrderException.class)
    ResponseEntity<ApiError> empty() {
        return ResponseEntity.badRequest().body(new ApiError("order_empty", Map.of("items", "required")));
    }

    /** ROL-29: placing twice is refused; the answer gives the number the order already has. */
    @ExceptionHandler(OrderAlreadyPlacedException.class)
    ResponseEntity<ApiError> alreadyPlaced(OrderAlreadyPlacedException exception) {
        var number = exception.orderNumber();
        return ResponseEntity.status(HttpStatus.CONFLICT).body(new ApiError("order_already_placed",
                number == null ? Map.of() : Map.of("orderNumber", number)));
    }

    record ApiError(String code, Map<String, String> fieldErrors) {}
}
