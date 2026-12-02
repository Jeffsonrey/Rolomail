package com.rolomail.product;

import java.math.BigDecimal;

public record ProductResponse(
        Long id,
        String name,
        String styleNumber,
        String category,
        BigDecimal basePrice,
        String imageDataUrl,
        String embroideryPlace,
        boolean active
) {
    static ProductResponse from(Product product) {
        return new ProductResponse(
                product.getId(),
                product.getName(),
                product.getStyleNumber(),
                product.getCategory(),
                product.getBasePrice(),
                product.getImageDataUrl(),
                product.getEmbroideryPlace(),
                product.isActive());
    }
}
