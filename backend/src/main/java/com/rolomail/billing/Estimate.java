package com.rolomail.billing;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

/**
 * Estimate aggregate (System Document, UC-02 Manage Billing): the price proposed to a client for one order. It owns
 * its lines and recalculates every amount when a line is added (BR-04):
 *
 * <pre>
 *   subtotal of the lines
 *   - product discount      (product lines, each with the standard discount of its product)
 *   - embroidery discount   (embroidery lines only, never the logo conversion fee)
 *   = subtotal after discounts
 *   + GST 5 % + QST 9.975 % (both on the subtotal after discounts)
 *   = total
 * </pre>
 *
 * Each amount shown is rounded to the cent, so the lines on the page always add up to the total.
 */
@Entity
@Table(name = "estimate")
public class Estimate {

    static final BigDecimal GST_PERCENT = new BigDecimal("5");
    static final BigDecimal QST_PERCENT = new BigDecimal("9.975");

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "order_id", nullable = false)
    private Long orderId;

    /** The Sales Representative who generated it. */
    @Column(name = "prepared_by", nullable = false)
    private Long preparedBy;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private EstimateStatus status;

    @Column(name = "embroidery_discount_percent", nullable = false, precision = 5, scale = 2)
    private BigDecimal embroideryDiscountPercent;

    @Column(nullable = false, precision = 12, scale = 2)
    private BigDecimal subtotal = Money.ZERO;

    @Column(name = "product_discount_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal productDiscountAmount = Money.ZERO;

    @Column(name = "embroidery_discount_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal embroideryDiscountAmount = Money.ZERO;

    @Column(name = "subtotal_after_discounts", nullable = false, precision = 12, scale = 2)
    private BigDecimal subtotalAfterDiscounts = Money.ZERO;

    @Column(name = "gst_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal gstAmount = Money.ZERO;

    @Column(name = "qst_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal qstAmount = Money.ZERO;

    @Column(name = "total_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal totalAmount = Money.ZERO;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @OneToMany(mappedBy = "estimate", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("id")
    private List<EstimateLine> lines = new ArrayList<>();

    protected Estimate() {
        // for JPA
    }

    private Estimate(Long orderId, Long preparedBy, BigDecimal embroideryDiscountPercent) {
        this.orderId = orderId;
        this.preparedBy = preparedBy;
        this.embroideryDiscountPercent = embroideryDiscountPercent;
        this.status = EstimateStatus.DRAFT;
        this.createdAt = Instant.now();
    }

    /** A new estimate without lines. */
    static Estimate draftFor(Long orderId, Long preparedBy, BigDecimal embroideryDiscountPercent) {
        return new Estimate(orderId, preparedBy, embroideryDiscountPercent);
    }

    /** @param unitPrice the price before the discount, with the extra price of the size */
    void addProductLine(String description, int quantity, BigDecimal unitPrice, BigDecimal discountPercent) {
        add(EstimateLineType.PRODUCT, description, quantity, unitPrice, discountPercent);
    }

    void addEmbroideryLine(String description, int quantity, BigDecimal unitPrice) {
        add(EstimateLineType.EMBROIDERY, description, quantity, unitPrice, embroideryDiscountPercent);
    }

    void addConversionFeeLine(String description, BigDecimal price) {
        add(EstimateLineType.CONVERSION_FEE, description, 1, price, BigDecimal.ZERO);
    }

    private void add(EstimateLineType type, String description, int quantity, BigDecimal unitPrice,
            BigDecimal discountPercent) {
        lines.add(new EstimateLine(this, type, description, quantity, unitPrice, discountPercent));
        recalculate();
    }

    private void recalculate() {
        subtotal = lines.stream().map(EstimateLine::getLineTotal).reduce(Money.ZERO, BigDecimal::add);
        productDiscountAmount = discountOn(EstimateLineType.PRODUCT);
        embroideryDiscountAmount = discountOn(EstimateLineType.EMBROIDERY);
        subtotalAfterDiscounts = subtotal.subtract(productDiscountAmount).subtract(embroideryDiscountAmount);
        gstAmount = Money.round(Money.percentOf(subtotalAfterDiscounts, GST_PERCENT));
        qstAmount = Money.round(Money.percentOf(subtotalAfterDiscounts, QST_PERCENT));
        totalAmount = subtotalAfterDiscounts.add(gstAmount).add(qstAmount);
    }

    private BigDecimal discountOn(EstimateLineType type) {
        return Money.round(lines.stream().filter(line -> line.getType() == type)
                .map(EstimateLine::exactDiscount).reduce(BigDecimal.ZERO, BigDecimal::add));
    }

    /**
     * The percentage to show beside "Product discount". Each product has its own standard discount, so there is one
     * only when every product line has the same.
     */
    public Optional<BigDecimal> getProductDiscountPercent() {
        var percents = lines.stream().filter(line -> line.getType() == EstimateLineType.PRODUCT)
                .map(line -> line.getDiscountPercent().stripTrailingZeros()).distinct().toList();
        return percents.size() == 1 ? Optional.of(percents.getFirst()) : Optional.empty();
    }

    public Long getId() {
        return id;
    }

    public Long getOrderId() {
        return orderId;
    }

    public Long getPreparedBy() {
        return preparedBy;
    }

    public EstimateStatus getStatus() {
        return status;
    }

    public BigDecimal getEmbroideryDiscountPercent() {
        return embroideryDiscountPercent;
    }

    public BigDecimal getSubtotal() {
        return subtotal;
    }

    public BigDecimal getProductDiscountAmount() {
        return productDiscountAmount;
    }

    public BigDecimal getEmbroideryDiscountAmount() {
        return embroideryDiscountAmount;
    }

    public BigDecimal getSubtotalAfterDiscounts() {
        return subtotalAfterDiscounts;
    }

    public BigDecimal getGstAmount() {
        return gstAmount;
    }

    public BigDecimal getQstAmount() {
        return qstAmount;
    }

    public BigDecimal getTotalAmount() {
        return totalAmount;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public List<EstimateLine> getLines() {
        return List.copyOf(lines);
    }
}
