package com.rolomail.billing;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.math.BigDecimal;

/**
 * One line of an estimate, at the price before discounts. It copies the price and the discount of the day the
 * estimate was made, so a later change in the catalog does not change the estimate.
 */
@Entity
@Table(name = "estimate_line")
public class EstimateLine {

    private static final BigDecimal MAX_PERCENT = BigDecimal.valueOf(100);

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "estimate_id", nullable = false)
    private Estimate estimate;

    @Enumerated(EnumType.STRING)
    @Column(name = "line_type", nullable = false, length = 20)
    private EstimateLineType type;

    @Column(nullable = false, length = 200)
    private String description;

    @Column(nullable = false)
    private int quantity;

    @Column(name = "unit_price", nullable = false, precision = 10, scale = 2)
    private BigDecimal unitPrice;

    @Column(name = "discount_percent", nullable = false, precision = 5, scale = 2)
    private BigDecimal discountPercent;

    @Column(name = "line_total", nullable = false, precision = 12, scale = 2)
    private BigDecimal lineTotal;

    protected EstimateLine() {
        // for JPA
    }

    EstimateLine(Estimate estimate, EstimateLineType type, String description, int quantity, BigDecimal unitPrice,
            BigDecimal discountPercent) {
        if (description == null || description.isBlank()) {
            throw new IllegalArgumentException("Description is required.");
        }
        if (quantity < 1) {
            throw new IllegalArgumentException("Enter a quantity of 1 or more.");
        }
        if (unitPrice.signum() < 0) {
            throw new IllegalArgumentException("Price cannot be negative.");
        }
        if (discountPercent.signum() < 0 || discountPercent.compareTo(MAX_PERCENT) > 0) {
            throw new IllegalArgumentException("Discount must be between 0 and 100.");
        }
        this.estimate = estimate;
        this.type = type;
        this.description = description.trim();
        this.quantity = quantity;
        this.unitPrice = Money.round(unitPrice);
        this.discountPercent = discountPercent;
        this.lineTotal = this.unitPrice.multiply(BigDecimal.valueOf(quantity));
    }

    /** The discount of this line, not rounded: {@link Estimate} rounds the sum once. */
    BigDecimal exactDiscount() {
        return Money.percentOf(lineTotal, discountPercent);
    }

    public Long getId() {
        return id;
    }

    public EstimateLineType getType() {
        return type;
    }

    public String getDescription() {
        return description;
    }

    public int getQuantity() {
        return quantity;
    }

    public BigDecimal getUnitPrice() {
        return unitPrice;
    }

    public BigDecimal getDiscountPercent() {
        return discountPercent;
    }

    public BigDecimal getLineTotal() {
        return lineTotal;
    }
}
