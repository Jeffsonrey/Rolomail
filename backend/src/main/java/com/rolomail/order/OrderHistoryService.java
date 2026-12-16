package com.rolomail.order;

import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Read-only summaries for the Sales Representative's client page (ROL-62 / MS2 section 6.2.4, US-04.4).
 * This view includes DRAFT from the order lifecycle (MS2 section 4.4.7); it exposes no draft-editing or review action.
 * The submission requirement for sales review and billing (MS2 section 3.2.12) is unchanged.
 * Business Client reads and writes use {@link OrderService} and its company-ownership checks.
 */
@Service
public class OrderHistoryService {
    private final OrderRepository orders;

    public OrderHistoryService(OrderRepository orders) {
        this.orders = orders;
    }

    @Transactional(readOnly = true)
    public List<OrderSummary> forClient(Long clientId) {
        return orders.findByClientIdOrderByCreatedAtDescIdDesc(clientId);
    }
}
