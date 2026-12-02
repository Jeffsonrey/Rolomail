package com.rolomail.product;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;

@Entity
@Table(name = "product")
public class Product {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 120)
    private String name;

    @Column(name = "style_number", nullable = false, length = 40)
    private String styleNumber;

    @Column(nullable = false, length = 30)
    private String category;

    @Column(name = "base_price", nullable = false, precision = 10, scale = 2)
    private BigDecimal basePrice;

    @Column(name = "image_data_url", nullable = false, columnDefinition = "text")
    private String imageDataUrl;

    @Column(name = "embroidery_place", nullable = false, length = 30)
    private String embroideryPlace;

    @Column(nullable = false)
    private boolean active = true;

    protected Product() {}

    Product(ProductRequest request) {
        updateFrom(request);
    }

    void updateFrom(ProductRequest request) {
        name = request.name().trim();
        styleNumber = request.styleNumber().trim();
        category = request.category();
        basePrice = request.basePrice();
        imageDataUrl = request.imageDataUrl();
        embroideryPlace = request.embroideryPlace();
    }

    void setActive(boolean active) {
        this.active = active;
    }

    public Long getId() {
        return id;
    }

    public String getName() {
        return name;
    }

    public String getStyleNumber() {
        return styleNumber;
    }

    public String getCategory() {
        return category;
    }

    public BigDecimal getBasePrice() {
        return basePrice;
    }

    public String getImageDataUrl() {
        return imageDataUrl;
    }

    public String getEmbroideryPlace() {
        return embroideryPlace;
    }

    public boolean isActive() {
        return active;
    }
}
