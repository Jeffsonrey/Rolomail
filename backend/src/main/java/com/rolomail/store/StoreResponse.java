package com.rolomail.store;

/** A store as the app shows it in the pick-up store choice (ROL-28). */
public record StoreResponse(Long id, String name, String street, String city, String postalCode,
        String phoneNumber) {

    static StoreResponse of(Store store) {
        return new StoreResponse(store.getId(), store.getName(), store.getStreet(), store.getCity(),
                store.getPostalCode(), store.getPhoneNumber());
    }
}
