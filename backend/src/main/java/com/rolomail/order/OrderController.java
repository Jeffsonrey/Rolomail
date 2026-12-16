package com.rolomail.order;

import com.rolomail.account.SignedInAccount;
import java.net.URI;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Order Controller (System Document, UC-17 with UC-04): a Business Client starts a draft for their company,
 * reopens it, adds products to it, chooses where to pick it up and places it. No company id is accepted from the request. Other roles get 403, a request without a token 401.
 */
@RestController
@RequestMapping("/api/orders")
@PreAuthorize("hasRole('BUSINESS_CLIENT')")
class OrderController {

    private final OrderService orders;

    OrderController(OrderService orders) {
        this.orders = orders;
    }

    @PostMapping("/drafts")
    ResponseEntity<OrderResponse> createDraft(@AuthenticationPrincipal SignedInAccount account) {
        var draft = orders.createDraft(account);
        return ResponseEntity.created(URI.create("/api/orders/" + draft.id())).body(draft);
    }

    /** The draft the company is preparing, to reopen the needs sheet (ROL-74); 404 when there is none yet. */
    @GetMapping("/drafts/current")
    OrderResponse currentDraft(@AuthenticationPrincipal SignedInAccount account) {
        return orders.currentDraft(account);
    }

    @GetMapping("/{id}")
    OrderResponse find(@PathVariable Long id, @AuthenticationPrincipal SignedInAccount account) {
        return orders.find(id, account);
    }

    @PutMapping("/{id}/pick-up-store")
    OrderResponse choosePickUpStore(@PathVariable Long id, @RequestBody PickUpStoreRequest request,
            @AuthenticationPrincipal SignedInAccount account) {
        return orders.choosePickUpStore(id, request.storeId(), account);
    }

    /** Adds a product to the needs sheet (ROL-74). The answer is the whole draft with its lines. */
    @PostMapping("/{id}/items")
    ResponseEntity<OrderResponse> addItem(@PathVariable Long id, @RequestBody AddItemRequest request,
            @AuthenticationPrincipal SignedInAccount account) {
        var order = orders.addItem(id, request, account);
        return ResponseEntity.created(URI.create("/api/orders/" + order.id())).body(order);
    }

    /**
     * Places the draft (ROL-29): it becomes SUBMITTED with its order number and can no longer be changed. Refused
     * without items (order_empty), without a store (store_required) or when placed already (order_already_placed).
     */
    @PostMapping("/{id}/place")
    OrderResponse place(@PathVariable Long id, @AuthenticationPrincipal SignedInAccount account) {
        return orders.place(id, account);
    }
}
