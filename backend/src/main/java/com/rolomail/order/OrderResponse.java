package com.rolomail.order;

import java.time.Instant;

/** An order as the Business Client sees it. Items come with the needs sheet tickets. */
public record OrderResponse(Long id, OrderStatus status, Long companyId, Long pickUpStoreId, int itemCount,
        Instant createdAt, Instant updatedAt) {

    static OrderResponse of(Order order) {
        return new OrderResponse(order.getId(), order.getStatus(), order.getClientId(), order.getPickUpStoreId(),
                order.getItems().size(), order.getCreatedAt(), order.getUpdatedAt());
    }
}
