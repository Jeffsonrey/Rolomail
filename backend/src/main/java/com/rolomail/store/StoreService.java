package com.rolomail.store;

import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The franchise stores an order can be picked up in (BR-19). Only active stores count. They are listed in a
 * fixed order, by name; the nearest store first comes with ROL-61.
 */
@Service
public class StoreService {

    private final StoreRepository stores;

    StoreService(StoreRepository stores) {
        this.stores = stores;
    }

    @Transactional(readOnly = true)
    public List<StoreResponse> findActive() {
        return stores.findByActiveTrueOrderByNameAsc().stream().map(StoreResponse::of).toList();
    }

    /** True only for a store of the franchise that is open: the server never trusts a store id it is sent. */
    @Transactional(readOnly = true)
    public boolean isActive(Long id) {
        return id != null && stores.existsByIdAndActiveTrue(id);
    }
}
