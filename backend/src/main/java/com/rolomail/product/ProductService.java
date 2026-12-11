package com.rolomail.product;

import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
class ProductService {

    private final ProductRepository products;

    ProductService(ProductRepository products) {
        this.products = products;
    }

    @Transactional(readOnly = true)
    List<ProductResponse> findAll(boolean includeInactive) {
        List<ProductCatalogItem> catalog = includeInactive
                ? products.findCatalogByOrderByNameAsc()
                : products.findActiveCatalogByOrderByNameAsc();
        return mapCatalog(catalog);
    }

    @Transactional(readOnly = true)
    List<ProductResponse> findAllActive() {
        return mapCatalog(products.findActiveCatalogByOrderByNameAsc());
    }

    @Transactional(readOnly = true)
    List<ProductResponse> search(String name, String category, Boolean active) {
        String normalizedName = name == null || name.isBlank() ? "" : escapeLikePattern(name.trim());
        String normalizedCategory = category == null || category.isBlank() ? "" : category;
        return mapCatalog(products.searchCatalog(normalizedName, normalizedCategory, active));
    }

    private List<ProductResponse> mapCatalog(List<ProductCatalogItem> catalog) {
        if (catalog.isEmpty()) {
            return List.of();
        }
        List<Long> productIds = catalog.stream().map(ProductCatalogItem::id).toList();
        Map<Long, List<ProductCatalogSize>> sizes = products.findCatalogSizes(productIds).stream()
                .collect(Collectors.groupingBy(ProductCatalogSize::productId));
        Map<Long, List<String>> colours = products.findCatalogColours(productIds).stream()
                .collect(Collectors.groupingBy(
                        ProductCatalogColour::productId,
                        Collectors.mapping(ProductCatalogColour::name, Collectors.toList())));
        return catalog.stream()
                .map(product -> ProductResponse.from(
                        product,
                        sizes.getOrDefault(product.id(), List.of()),
                        colours.getOrDefault(product.id(), List.of())))
                .toList();
    }

    private String escapeLikePattern(String value) {
        return value.replace("\\", "\\\\")
                .replace("%", "\\%")
                .replace("_", "\\_");
    }

    @Transactional(readOnly = true)
    ProductResponse findById(Long id, boolean includeInactive) {
        return ProductResponse.from(findVisibleProduct(id, includeInactive));
    }

    @Transactional(readOnly = true)
    ProductImage findImage(Long id, boolean includeInactive) {
        String imageDataUrl = findVisibleProduct(id, includeInactive).getImageDataUrl();
        int typeSeparator = imageDataUrl.indexOf(';');
        int dataSeparator = imageDataUrl.indexOf(',');
        if (!imageDataUrl.startsWith("data:image/") || typeSeparator < 0 || dataSeparator < typeSeparator
                || !imageDataUrl.substring(typeSeparator, dataSeparator).equals(";base64")) {
            throw invalidImageData(null);
        }
        try {
            String contentType = imageDataUrl.substring("data:".length(), typeSeparator);
            byte[] content = Base64.getDecoder().decode(imageDataUrl.substring(dataSeparator + 1));
            return new ProductImage(content, MediaType.parseMediaType(contentType));
        } catch (IllegalArgumentException exception) {
            throw invalidImageData(exception);
        }
    }

    @Transactional
    ProductResponse create(ProductRequest request) {
        // Check before saving so the API can return the ticket's friendly duplicate-style-number error.
        ensureStyleNumberIsUnique(request.styleNumber(), null);
        return ProductResponse.from(products.save(new Product(request)));
    }

    @Transactional
    ProductResponse update(Long id, ProductRequest request) {
        Product product = findProduct(id);
        ensureStyleNumberIsUnique(request.styleNumber(), id);
        product.updateFrom(request);
        return ProductResponse.from(products.save(product));
    }

    @Transactional
    ProductResponse setActive(Long id, boolean active) {
        Product product = findProduct(id);
        product.setActive(active);
        return ProductResponse.from(products.save(product));
    }

    private Product findProduct(Long id) {
        return products.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Product not found."));
    }

    private Product findVisibleProduct(Long id, boolean includeInactive) {
        Product product = findProduct(id);
        if (!includeInactive && !product.isActive()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Product not found.");
        }
        return product;
    }

    private ResponseStatusException invalidImageData(Throwable cause) {
        return new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Product image data is invalid.", cause);
    }

    private void ensureStyleNumberIsUnique(String styleNumber, Long id) {
        // Ignore case for user-facing duplicates; the database index also protects against concurrent requests.
        boolean exists = id == null
                ? products.existsByStyleNumberIgnoreCase(styleNumber.trim())
                : products.existsByStyleNumberIgnoreCaseAndIdNot(styleNumber.trim(), id);
        if (exists) {
            throw new DuplicateStyleNumberException();
        }
    }
}

record ProductImage(byte[] content, MediaType contentType) {}
