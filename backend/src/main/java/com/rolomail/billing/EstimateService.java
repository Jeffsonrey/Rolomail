package com.rolomail.billing;

import com.rolomail.account.SignedInAccount;
import com.rolomail.client.Client;
import com.rolomail.client.ClientRepository;
import com.rolomail.client.PriceLevel;
import com.rolomail.order.Order;
import com.rolomail.order.OrderItem;
import com.rolomail.order.OrderRepository;
import com.rolomail.order.OrderStatus;
import com.rolomail.product.Product;
import com.rolomail.product.ProductRepository;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Generates the standard estimate of a reviewed order (ROL-75, UC-02 with BR-03 and BR-04). Each product line copies
 * the price of its size and the standard discount of its product on the day the estimate is made.
 *
 * <p>The embroidery price is typed in by the Sales Representative in ROL-35; until then the embroidery line is at
 * $0.00, with the embroidery discount set in {@code rolomail.billing.embroidery-discount-percent}.
 */
@Service
public class EstimateService {

    static final String EMBROIDERY_DESCRIPTION = "Embroidery";
    static final String OPEN_ESTIMATE_INDEX = "estimate_one_open_per_order";
    private static final List<EstimateStatus> OPEN = List.of(EstimateStatus.DRAFT, EstimateStatus.SENT);

    private final EstimateRepository estimates;
    private final OrderRepository orders;
    private final ClientRepository clients;
    private final ProductRepository products;
    private final BigDecimal embroideryDiscountPercent;

    EstimateService(EstimateRepository estimates, OrderRepository orders, ClientRepository clients,
            ProductRepository products,
            @Value("${rolomail.billing.embroidery-discount-percent:10}") BigDecimal embroideryDiscountPercent) {
        this.estimates = estimates;
        this.orders = orders;
        this.clients = clients;
        this.products = products;
        this.embroideryDiscountPercent = embroideryDiscountPercent;
    }

    @Transactional
    public EstimateResponse generate(Long orderId, SignedInAccount account) {
        Order order = orders.findById(orderId).orElseThrow(() -> new EstimateNotFoundException("order_not_found"));
        if (order.getStatus() != OrderStatus.REVIEWED) {
            throw new EstimateRefusedException("order_not_reviewed");
        }
        Client client = clientOf(order);
        if (client.getPriceLevel() != PriceLevel.STANDARD) {
            throw new EstimateRefusedException("standard_client_only");
        }
        List<OrderItem> items = order.getItems();
        if (items.isEmpty()) {
            throw new EstimateRefusedException("order_empty");
        }
        if (estimates.existsByOrderIdAndStatusIn(orderId, OPEN)) {
            throw new EstimateRefusedException("estimate_exists");
        }

        var estimate = Estimate.draftFor(orderId, account.id(), embroideryDiscountPercent);
        Map<Long, Product> byId = products.findAllById(items.stream().map(OrderItem::getProductId).toList())
                .stream().collect(Collectors.toMap(Product::getId, Function.identity()));
        int pieces = 0;
        for (OrderItem item : items) {
            Product product = byId.get(item.getProductId());
            BigDecimal extraPrice = product.getSizePrices().get(item.getSize());
            if (extraPrice == null) {
                // The size was removed from the product after the order was made: no price, no estimate (BR-03).
                throw new EstimateRefusedException("size_not_priced");
            }
            BigDecimal unitPrice = product.getBasePrice().add(extraPrice);
            estimate.addProductLine(product.getName() + " (" + item.getSize() + ")", item.getQuantity(), unitPrice,
                    product.getStandardDiscount());
            pieces += item.getQuantity();
        }
        estimate.addEmbroideryLine(EMBROIDERY_DESCRIPTION, pieces, BigDecimal.ZERO);

        try {
            return EstimateResponse.of(estimates.saveAndFlush(estimate), client.getCompanyName());
        } catch (DataIntegrityViolationException refused) {
            // Two Sales Representatives generated it at the same time: the unique index keeps one open estimate.
            // Any other database error is a real error, not a duplicate.
            if (String.valueOf(refused.getMessage()).contains(OPEN_ESTIMATE_INDEX)) {
                throw new EstimateRefusedException("estimate_exists");
            }
            throw refused;
        }
    }

    /** The latest estimate of the order, so the page shows it again after a reload. */
    @Transactional(readOnly = true)
    public EstimateResponse latest(Long orderId) {
        Order order = orders.findById(orderId).orElseThrow(() -> new EstimateNotFoundException("order_not_found"));
        return estimates.findFirstByOrderIdOrderByIdDesc(orderId)
                .map(estimate -> EstimateResponse.of(estimate, clientOf(order).getCompanyName()))
                .orElseThrow(() -> new EstimateNotFoundException("estimate_not_found"));
    }

    private Client clientOf(Order order) {
        return clients.findById(order.getClientId()).orElseThrow();
    }
}
