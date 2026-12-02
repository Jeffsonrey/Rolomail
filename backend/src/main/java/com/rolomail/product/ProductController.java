package com.rolomail.product;

import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/products")
class ProductController {

    private final ProductService products;

    ProductController(ProductService products) {
        this.products = products;
    }

    @GetMapping
    List<ProductResponse> findAll() {
        return products.findAll();
    }

    @GetMapping("/active")
    List<ProductResponse> findAllActive() {
        return products.findAllActive();
    }

    @GetMapping("/{id}")
    ProductResponse findById(@PathVariable Long id) {
        return products.findById(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    ProductResponse create(@Valid @RequestBody ProductRequest request) {
        return products.create(request);
    }

    @PutMapping("/{id}")
    ProductResponse update(@PathVariable Long id, @Valid @RequestBody ProductRequest request) {
        return products.update(id, request);
    }

    @PatchMapping("/{id}/status")
    ProductResponse setStatus(@PathVariable Long id, @Valid @RequestBody ProductStatusRequest request) {
        return products.setActive(id, request.active());
    }

    @PutMapping("/{id}/status")
    ProductResponse replaceStatus(@PathVariable Long id, @Valid @RequestBody ProductStatusRequest request) {
        return products.setActive(id, request.active());
    }
}
