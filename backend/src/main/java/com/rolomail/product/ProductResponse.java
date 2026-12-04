package com.rolomail.product;

import java.math.BigDecimal;
import java.util.List;

public record ProductResponse(
        Long id,
        String name,
        String styleNumber,
        String category,
        BigDecimal basePrice,
        String imageDataUrl,
        String embroideryPlace,
        List<ProductSizeResponse> sizes,
        List<String> colours,
        BigDecimal standardDiscount,
        boolean active
) {
    public ProductResponse(Long id, String name, String styleNumber, String category,
                           BigDecimal basePrice, String imageDataUrl, String embroideryPlace,
                           boolean active) {
        this(id, name, styleNumber, category, basePrice, imageDataUrl, embroideryPlace,
                List.of(), List.of(), BigDecimal.ZERO, active);
    }

    static ProductResponse from(Product product) {
        return new ProductResponse(
                product.getId(),
                product.getName(),
                product.getStyleNumber(),
                product.getCategory(),
                product.getBasePrice(),
                product.getImageDataUrl(),
                product.getEmbroideryPlace(),
                product.getSizePrices().entrySet().stream()
                        .map(entry -> new ProductSizeResponse(
                                entry.getKey(),
                                entry.getValue(),
                                product.standardClientPrice(entry.getKey())))
                        .toList(),
                product.getColours(),
                product.getStandardDiscount(),
                product.isActive());
    }
}

record ProductSizeResponse(String name, BigDecimal extraPrice, BigDecimal standardClientPrice) {}
