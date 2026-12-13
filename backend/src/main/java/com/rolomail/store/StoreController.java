package com.rolomail.store;

import java.util.List;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** The store list (ROL-28). Every signed-in role may read it; a request without a token gets 401. */
@RestController
@RequestMapping("/api/stores")
class StoreController {

    private final StoreService stores;

    StoreController(StoreService stores) {
        this.stores = stores;
    }

    @GetMapping
    @PreAuthorize("isAuthenticated()")
    List<StoreResponse> findActive() {
        return stores.findActive();
    }
}
