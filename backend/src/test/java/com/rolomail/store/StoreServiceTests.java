package com.rolomail.store;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import org.junit.jupiter.api.Test;

/** ROL-28: only an active franchise store can be chosen, whatever id the app sends. */
class StoreServiceTests {

    private final StoreRepository stores = mock(StoreRepository.class);
    private final StoreService service = new StoreService(stores);

    @Test
    void anActiveStoreCanBeChosen() {
        when(stores.existsByIdAndActiveTrue(2L)).thenReturn(true);

        assertThat(service.isActive(2L)).isTrue();
    }

    @Test
    void anUnknownOrClosedStoreCannotBeChosen() {
        when(stores.existsByIdAndActiveTrue(99L)).thenReturn(false);

        assertThat(service.isActive(99L)).isFalse();
    }

    @Test
    void noStoreIsNotAStore() {
        assertThat(service.isActive(null)).isFalse();
        verify(stores, never()).existsByIdAndActiveTrue(any());
    }
}
