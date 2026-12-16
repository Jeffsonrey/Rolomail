package com.rolomail.order;

import java.time.Instant;
import java.util.List;
import java.util.Map;

/**
 * An order as the Business Client sees it, with the lines of its needs sheet (ROL-74). {@code orderNumber} and
 * {@code submittedAt} are set once the order is placed (ROL-29). The product name, image and
 * embroidery place of each line are read from the product, so the place is always the one L'Équipeur set (BR-20).
 */
public record OrderResponse(Long id, OrderStatus status, String orderNumber, Long companyId, Long pickUpStoreId,
        int itemCount, List<ItemResponse> items, Instant createdAt, Instant updatedAt, Instant submittedAt) {

    /**
     * One needs sheet line. {@code embroideryPlace} is read only: the client cannot change it. The category tells the
     * app which garment to draw the place on.
     */
    public record ItemResponse(Long id, Long productId, String productName, String category, String imageUrl,
            String size, String colour, int quantity, String notes, String embroideryPlace) {

        static ItemResponse of(OrderItem item, OrderableProduct product) {
            return new ItemResponse(item.getId(), item.getProductId(), product.name(), product.category(),
                    product.imageUrl(), item.getSize(), item.getColour(), item.getQuantity(), item.getNotes(),
                    product.embroideryPlace());
        }
    }

    /** {@code products} holds the product of every line, by id. */
    static OrderResponse of(Order order, Map<Long, OrderableProduct> products) {
        var items = order.getItems().stream()
                .map(item -> ItemResponse.of(item, products.get(item.getProductId())))
                .toList();
        return new OrderResponse(order.getId(), order.getStatus(), order.getOrderNumber(), order.getClientId(),
                order.getPickUpStoreId(), items.size(), items, order.getCreatedAt(), order.getUpdatedAt(),
                order.getSubmittedAt());
    }
}
