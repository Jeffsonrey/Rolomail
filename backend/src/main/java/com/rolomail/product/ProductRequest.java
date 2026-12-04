package com.rolomail.product;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

public record ProductRequest(
        @NotBlank(message = "Name is required.")
        @Size(max = 120, message = "Name must be 120 characters or fewer.")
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
        @NotBlank(message = "Choose an image.")
        @Size(max = 1_398_128, message = "Choose an image smaller than 1 MB.")
        @Pattern(regexp = "data:image/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}",
                message = "Choose a supported image file.")
        String imageDataUrl,
        @NotBlank(message = "Choose an embroidery place.")
        @Pattern(regexp = "NONE|FRONT_TOP_LEFT|FRONT_TOP_RIGHT|LEFT_SLEEVE|RIGHT_SLEEVE|BACK",
                message = "Choose an embroidery place.")
        String embroideryPlace
) {}
