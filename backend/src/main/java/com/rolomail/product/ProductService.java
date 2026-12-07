package com.rolomail.product;

import java.util.List;
import org.springframework.http.HttpStatus;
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
    List<ProductResponse> findAll() {
        return products.findAllByOrderByNameAsc().stream().map(ProductResponse::from).toList();
    }

    @Transactional(readOnly = true)
    List<ProductResponse> findAllActive() {
        return products.findAllByActiveTrueOrderByNameAsc().stream().map(ProductResponse::from).toList();
    }

    @Transactional(readOnly = true)
    List<ProductResponse> search(String name, String category, Boolean active) {
        String normalizedName = name == null || name.isBlank() ? "" : escapeLikePattern(name.trim());
        String normalizedCategory = category == null || category.isBlank() ? "" : category;
        return products.search(normalizedName, normalizedCategory, active).stream()
                .map(ProductResponse::from)
                .toList();
    }

    private String escapeLikePattern(String value) {
        return value.replace("\\", "\\\\")
                .replace("%", "\\%")
                .replace("_", "\\_");
    }

    @Transactional(readOnly = true)
    ProductResponse findById(Long id) {
        return ProductResponse.from(findProduct(id));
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
