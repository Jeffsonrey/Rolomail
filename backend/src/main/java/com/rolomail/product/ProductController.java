package com.rolomail.product;

import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

// Who may call what (System Document, Product Controller): business clients and sales representatives read
// the catalog; only sales representatives change it. Other roles get 403, a request without a token 401.
@RestController
@RequestMapping("/api/products")
class ProductController {

    private final ProductService products;

    ProductController(ProductService products) {
        this.products = products;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('BUSINESS_CLIENT', 'SALES_REPRESENTATIVE')")
    List<ProductResponse> findAll() {
        return products.findAll();
    }

    @GetMapping("/active")
    @PreAuthorize("hasAnyRole('BUSINESS_CLIENT', 'SALES_REPRESENTATIVE')")
    List<ProductResponse> findAllActive() {
        return products.findAllActive();
    }

    @GetMapping("/search")
    @PreAuthorize("hasRole('SALES_REPRESENTATIVE')")
    List<ProductResponse> search(
            @RequestParam(required = false) String name,
            @RequestParam(required = false) String category,
            @RequestParam(required = false) Boolean active) {
        return products.search(name, category, active);
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('BUSINESS_CLIENT', 'SALES_REPRESENTATIVE')")
    ProductResponse findById(@PathVariable Long id) {
        return products.findById(id);
    }

    @PostMapping
    @PreAuthorize("hasRole('SALES_REPRESENTATIVE')")
    @ResponseStatus(HttpStatus.CREATED)
    ProductResponse create(@Valid @RequestBody ProductRequest request) {
        return products.create(request);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('SALES_REPRESENTATIVE')")
    ProductResponse update(@PathVariable Long id, @Valid @RequestBody ProductRequest request) {
        return products.update(id, request);
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasRole('SALES_REPRESENTATIVE')")
    ProductResponse setStatus(@PathVariable Long id, @Valid @RequestBody ProductStatusRequest request) {
        return products.setActive(id, request.active());
    }

}
