package com.rolomail.billing;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

/**
 * An estimate as the estimate page shows it (ROL-75). {@code productDiscountPercent} is null when the products have
 * different standard discounts, so the page shows "Product discount" without a percentage.
 */
public record EstimateResponse(
        Long id,
        Long orderId,
        String companyName,
        EstimateStatus status,
        List<Line> lines,
        BigDecimal subtotal,
        BigDecimal productDiscountPercent,
        BigDecimal productDiscountAmount,
        BigDecimal embroideryDiscountPercent,
        BigDecimal embroideryDiscountAmount,
        BigDecimal subtotalAfterDiscounts,
        BigDecimal gstAmount,
        BigDecimal qstAmount,
        BigDecimal totalAmount,
        Instant createdAt) {

    /** One line, at the price before the discount. */
    public record Line(Long id, EstimateLineType type, String description, int quantity, BigDecimal unitPrice,
            BigDecimal discountPercent, BigDecimal lineTotal) {

        static Line of(EstimateLine line) {
            return new Line(line.getId(), line.getType(), line.getDescription(), line.getQuantity(),
                    line.getUnitPrice(), line.getDiscountPercent(), line.getLineTotal());
        }
    }

    static EstimateResponse of(Estimate estimate, String companyName) {
        var productDiscountPercent = estimate.getProductDiscountPercent().map(Money::plainPercent).orElse(null);
        return new EstimateResponse(estimate.getId(), estimate.getOrderId(), companyName, estimate.getStatus(),
                estimate.getLines().stream().map(Line::of).toList(), estimate.getSubtotal(),
                productDiscountPercent, estimate.getProductDiscountAmount(),
                Money.plainPercent(estimate.getEmbroideryDiscountPercent()), estimate.getEmbroideryDiscountAmount(),
                estimate.getSubtotalAfterDiscounts(), estimate.getGstAmount(), estimate.getQstAmount(),
                estimate.getTotalAmount(), estimate.getCreatedAt());
    }
}
