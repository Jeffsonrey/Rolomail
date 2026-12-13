package com.rolomail.order;

/** The store chosen for picking up the order. Null means none was chosen and is refused. */
record PickUpStoreRequest(Long storeId) {}
