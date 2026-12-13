package com.rolomail.product;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.NotEmpty;
import java.math.BigDecimal;
import java.util.List;
import java.util.Objects;

public record ProductRequest(
        @NotBlank(message = "Name is required.")
        @Size(max = 120, message = "Name must be 120 characters or fewer.")
        @Pattern(regexp = "[\\p{L}\\p{M}\\p{N}\\p{Zs}&'’.,()/+-]+",
                message = "Name contains invalid characters.")
        String name,
        // The user story limits style numbers to 40 characters; uniqueness is enforced in the service and database.
        @NotBlank(message = "Style number is required.")
        @Size(max = 40, message = "Style number must be 40 characters or fewer.")
        String styleNumber,
        @NotBlank(message = "Choose a category.")
        @Pattern(regexp = "TOPS|BOTTOMS|OUTERWEAR|ACCESSORIES|FOOTWEAR", message = "Choose a category.")
        String category,
        @NotNull(message = "Enter a valid price.")
        @DecimalMin(value = "0.01", message = "Enter a valid price.")
        @Digits(integer = 8, fraction = 2, message = "Enter a valid price.")
        BigDecimal basePrice,
        @NotBlank(message = "Choose an image.", groups = OnCreate.class)
        @Size(max = 1_398_128, message = "Choose an image smaller than 1 MB.")
        @Pattern(regexp = "data:image/(png|jpeg|webp|gif);base64,(?=.+)(?:[A-Za-z0-9+/]{4})*"
                + "(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=|[A-Za-z0-9+/]{2}|[A-Za-z0-9+/]{3})?",
                message = "Choose a supported image file.")
        String imageDataUrl,
        @NotBlank(message = "Choose an embroidery place.")
        @Pattern(regexp = "NONE|FRONT_TOP_LEFT|FRONT_TOP_RIGHT|LEFT_SLEEVE|RIGHT_SLEEVE|BACK|BIG_FRONT|BIG_BACK",
                message = "Choose an embroidery place.")
        String embroideryPlace,
        @NotEmpty(message = "Add at least one size.")
        List<@jakarta.validation.Valid SizeVariantRequest> sizes,
        @Size(max = 100, message = "Add 100 colours or fewer.")
        List<@NotBlank(message = "Colour is required.") @Size(max = 40, message = "Colour must be 40 characters or fewer.") String> colours,
        @NotNull(message = "Discount must be between 0 and 100.")
        @DecimalMin(value = "0", message = "Discount must be between 0 and 100.")
        @DecimalMax(value = "100", message = "Discount must be between 0 and 100.")
        @Digits(integer = 3, fraction = 2, message = "Discount must have no more than two decimal places.")
        BigDecimal standardDiscount,
        @Size(max = 1000, message = "Maximum 1000 characters.")
        String description
) {
    interface OnCreate extends jakarta.validation.groups.Default {}

    public ProductRequest(String name, String styleNumber, String category, BigDecimal basePrice,
                          String imageDataUrl, String embroideryPlace) {
        this(name, styleNumber, category, basePrice, imageDataUrl, embroideryPlace,
                List.of(), List.of(), BigDecimal.ZERO, null);
    }

    public ProductRequest(String name, String styleNumber, String category, BigDecimal basePrice,
                          String imageDataUrl, String embroideryPlace,
                          List<SizeVariantRequest> sizes, List<String> colours, BigDecimal standardDiscount) {
        this(name, styleNumber, category, basePrice, imageDataUrl, embroideryPlace,
                sizes, colours, standardDiscount, null);
    }

    public java.util.Map<String, BigDecimal> sizePrices() {
        if (sizes == null) return java.util.Map.of();
        java.util.LinkedHashMap<String, BigDecimal> prices = new java.util.LinkedHashMap<>();
        for (SizeVariantRequest size : sizes) {
            if (size != null && size.name() != null) {
                String name = size.name().trim();
                if (!name.isEmpty()) prices.put(name, size.extraPrice());
            }
        }
        return prices;
    }

    public java.util.List<String> savedColours() {
        if (colours == null) return java.util.List.of();
        return colours.stream()
                .filter(Objects::nonNull)
                .map(String::trim)
                .filter(colour -> !colour.isEmpty())
                .distinct()
                .toList();
    }

    public record SizeVariantRequest(
            @NotBlank(message = "Enter a size.")
            @Size(max = 40, message = "Size must be 40 characters or fewer.")
            String name,
            @NotNull(message = "Price cannot be below 0.")
            @DecimalMin(value = "0", message = "Price cannot be below 0.")
            @Digits(integer = 8, fraction = 2, message = "Enter a valid price.")
            BigDecimal extraPrice
    ) {}
}
