package com.rolomail.billing;

import com.rolomail.account.SignedInAccount;
import java.net.URI;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Billing Controller (System Document: POST /orders/{id}/estimate). Only a Sales Representative generates and reads
 * estimates; other roles get 403, a request without a token 401.
 */
@RestController
@RequestMapping("/api/orders/{orderId}/estimate")
@PreAuthorize("hasRole('SALES_REPRESENTATIVE')")
class EstimateController {

    private final EstimateService estimates;

    EstimateController(EstimateService estimates) {
        this.estimates = estimates;
    }

    @PostMapping
    ResponseEntity<EstimateResponse> generate(@PathVariable Long orderId,
            @AuthenticationPrincipal SignedInAccount account) {
        var estimate = estimates.generate(orderId, account);
        return ResponseEntity.created(URI.create("/api/orders/" + orderId + "/estimate")).body(estimate);
    }

    @GetMapping
    EstimateResponse latest(@PathVariable Long orderId) {
        return estimates.latest(orderId);
    }
}
