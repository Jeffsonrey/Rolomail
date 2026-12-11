package com.rolomail.product;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Comparator;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;

public record ProductResponse(
        Long id,
        String name,
        String styleNumber,
        String category,
        BigDecimal basePrice,
        String imageUrl,
        String embroideryPlace,
        List<ProductSizeResponse> sizes,
        List<String> colours,
        BigDecimal standardDiscount,
        boolean active
) {
    private static final List<String> STANDARD_SIZE_ORDER = List.of("XS", "S", "M", "L", "XL", "2XL", "3XL");

    public ProductResponse(Long id, String name, String styleNumber, String category,
                           BigDecimal basePrice, String imageUrl, String embroideryPlace,
                           boolean active) {
        this(id, name, styleNumber, category, basePrice, imageUrl, embroideryPlace,
                List.of(), List.of(), BigDecimal.ZERO, active);
    }

    static ProductResponse from(Product product) {
        return new ProductResponse(
                product.getId(),
                product.getName(),
                product.getStyleNumber(),
                product.getCategory(),
                product.getBasePrice(),
                imageUrl(product),
                product.getEmbroideryPlace(),
                product.getSizePrices().entrySet().stream()
                        .sorted(Comparator
                                .comparingInt((Map.Entry<String, BigDecimal> entry) -> sizeOrder(entry.getKey()))
                                .thenComparing(Map.Entry::getKey))
                        .map(entry -> new ProductSizeResponse(
                                entry.getKey(),
                                entry.getValue(),
                                product.standardClientPrice(entry.getKey())))
                        .toList(),
                product.getColours().stream()
                        .sorted(String.CASE_INSENSITIVE_ORDER.thenComparing(Comparator.naturalOrder()))
                        .toList(),
                product.getStandardDiscount(),
                product.isActive());
    }

    private static int sizeOrder(String size) {
        int index = STANDARD_SIZE_ORDER.indexOf(size);
        return index < 0 ? STANDARD_SIZE_ORDER.size() : index;
    }

    private static String imageUrl(Product product) {
        try {
            byte[] fingerprint = MessageDigest.getInstance("SHA-256")
                    .digest(product.getImageDataUrl().getBytes(StandardCharsets.UTF_8));
            return "/api/products/" + product.getId() + "/image?v=" + HexFormat.of().formatHex(fingerprint);
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 is not available.", exception);
        }
    }
}

record ProductSizeResponse(String name, BigDecimal extraPrice, BigDecimal standardClientPrice) {}
