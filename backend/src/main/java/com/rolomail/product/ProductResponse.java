package com.rolomail.product;

import java.math.BigDecimal;
import java.util.Comparator;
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
        boolean active,
        String description
) {
    private static final List<String> STANDARD_SIZE_ORDER =
            List.of("One size", "XS", "S", "M", "L", "XL", "2XL", "3XL");

    public ProductResponse(Long id, String name, String styleNumber, String category,
                           BigDecimal basePrice, String imageUrl, String embroideryPlace,
                           boolean active) {
        this(id, name, styleNumber, category, basePrice, imageUrl, embroideryPlace,
                List.of(), List.of(), BigDecimal.ZERO, active, null);
    }

    public ProductResponse(Long id, String name, String styleNumber, String category,
                           BigDecimal basePrice, String imageUrl, String embroideryPlace,
                           List<ProductSizeResponse> sizes, List<String> colours,
                           BigDecimal standardDiscount, boolean active) {
        this(id, name, styleNumber, category, basePrice, imageUrl, embroideryPlace,
                sizes, colours, standardDiscount, active, null);
    }

    static ProductResponse from(Product product) {
        return new ProductResponse(
                product.getId(),
                product.getName(),
                product.getStyleNumber(),
                product.getCategory(),
                product.getBasePrice(),
                imageUrl(product.getId(), product.getImageVersion()),
                product.getEmbroideryPlace(),
                product.getSizePrices().entrySet().stream()
                        .sorted(Comparator.comparing(
                                (Map.Entry<String, BigDecimal> entry) -> entry.getKey(),
                                ProductResponse::compareSizes))
                        .map(entry -> new ProductSizeResponse(
                                entry.getKey(),
                                entry.getValue(),
                                product.standardClientPrice(entry.getKey())))
                        .toList(),
                product.getColours().stream()
                        .sorted(String.CASE_INSENSITIVE_ORDER.thenComparing(Comparator.naturalOrder()))
                        .toList(),
                product.getStandardDiscount(),
                product.isActive(),
                product.getDescription());
    }

    private static int sizeOrder(String size) {
        for (int index = 0; index < STANDARD_SIZE_ORDER.size(); index++) {
            if (STANDARD_SIZE_ORDER.get(index).equalsIgnoreCase(size)) {
                return index;
            }
        }
        if (isNumericSize(size)) {
            return STANDARD_SIZE_ORDER.size();
        }
        return STANDARD_SIZE_ORDER.size() + 1;
    }

    private static int compareSizes(String left, String right) {
        int leftOrder = sizeOrder(left);
        int rightOrder = sizeOrder(right);
        int orderComparison = Integer.compare(leftOrder, rightOrder);
        if (orderComparison != 0) {
            return orderComparison;
        }
        if (leftOrder == STANDARD_SIZE_ORDER.size()) {
            int numericComparison = new BigDecimal(left).compareTo(new BigDecimal(right));
            if (numericComparison != 0) {
                return numericComparison;
            }
        }
        int caseComparison = String.CASE_INSENSITIVE_ORDER.compare(left, right);
        return caseComparison != 0 ? caseComparison : left.compareTo(right);
    }

    private static boolean isNumericSize(String size) {
        try {
            new BigDecimal(size);
            return true;
        } catch (NumberFormatException ignored) {
            return false;
        }
    }

    static ProductResponse from(ProductCatalogItem product, List<ProductCatalogSize> sizes, List<String> colours) {
        List<ProductSizeResponse> sizeResponses = sizes.stream()
                .sorted(Comparator.comparing(ProductCatalogSize::name, ProductResponse::compareSizes))
                .map(size -> new ProductSizeResponse(
                        size.name(),
                        size.extraPrice(),
                        Product.standardClientPrice(product.basePrice(), size.extraPrice(), product.standardDiscount())))
                .toList();
        return new ProductResponse(
                product.id(),
                product.name(),
                product.styleNumber(),
                product.category(),
                product.basePrice(),
                imageUrl(product.id(), product.imageVersion()),
                product.embroideryPlace(),
                sizeResponses,
                colours.stream()
                        .sorted(String.CASE_INSENSITIVE_ORDER.thenComparing(Comparator.naturalOrder()))
                        .toList(),
                product.standardDiscount(),
                product.active(),
                product.description());
    }

    private static String imageUrl(Long id, String version) {
        return "/api/products/" + id + "/image?v=" + version;
    }
}

record ProductSizeResponse(String name, BigDecimal extraPrice, BigDecimal standardClientPrice) {}
record ProductCatalogItem(
        Long id,
        String name,
        String styleNumber,
        String category,
        BigDecimal basePrice,
        String imageVersion,
        String embroideryPlace,
        BigDecimal standardDiscount,
        boolean active,
        String description) {
    ProductCatalogItem(Long id, String name, String styleNumber, String category, BigDecimal basePrice,
                       String imageVersion, String embroideryPlace, BigDecimal standardDiscount, boolean active) {
        this(id, name, styleNumber, category, basePrice, imageVersion, embroideryPlace,
                standardDiscount, active, null);
    }
}
record ProductCatalogSize(Long productId, String name, BigDecimal extraPrice) {}
record ProductCatalogColour(Long productId, String name) {}
