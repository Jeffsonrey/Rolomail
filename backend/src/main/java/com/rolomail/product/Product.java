package com.rolomail.product;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.MapKeyColumn;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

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

    @Column(name = "standard_discount", nullable = false, precision = 5, scale = 2)
    private BigDecimal standardDiscount = BigDecimal.ZERO;

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "product_size", joinColumns = @JoinColumn(name = "product_id"))
    @MapKeyColumn(name = "name")
    @Column(name = "extra_price", nullable = false, precision = 10, scale = 2)
    private Map<String, BigDecimal> sizePrices = new LinkedHashMap<>();

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "product_colour", joinColumns = @JoinColumn(name = "product_id"))
    @Column(name = "name")
    private List<String> colours = new ArrayList<>();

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
        if (request.imageDataUrl() != null) {
            imageDataUrl = request.imageDataUrl();
        }
        embroideryPlace = request.embroideryPlace();
        standardDiscount = request.standardDiscount() == null ? BigDecimal.ZERO : request.standardDiscount();
        sizePrices.clear();
        sizePrices.putAll(request.sizePrices());
        colours.clear();
        colours.addAll(request.savedColours());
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

    public BigDecimal getStandardDiscount() {
        return standardDiscount;
    }

    public Map<String, BigDecimal> getSizePrices() {
        return sizePrices;
    }

    public List<String> getColours() {
        return colours;
    }

    BigDecimal standardClientPrice(String size) {
        BigDecimal extraPrice = sizePrices.get(size);
        if (extraPrice == null) {
            throw new IllegalArgumentException("The selected size is not available for this product.");
        }
        BigDecimal undiscountedPrice = basePrice.add(extraPrice);
        BigDecimal discountMultiplier = BigDecimal.ONE.subtract(
                standardDiscount.movePointLeft(2));
        return undiscountedPrice.multiply(discountMultiplier).setScale(2, RoundingMode.HALF_UP);
    }
}
