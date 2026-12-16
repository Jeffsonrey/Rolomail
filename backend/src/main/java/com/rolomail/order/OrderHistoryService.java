package com.rolomail.order;

import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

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
