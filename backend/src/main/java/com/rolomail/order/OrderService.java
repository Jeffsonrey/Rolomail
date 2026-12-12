package com.rolomail.order;

import com.rolomail.account.SignedInAccount;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Drafts of the signed-in Business Client's company. The company always comes from the signed-in account,
 * never from the request, so a client can neither create nor read an order of another company.
 */
@Service
public class OrderService {

    private final OrderRepository orders;

    public OrderService(OrderRepository orders) {
        this.orders = orders;
    }

    @Transactional
    public OrderResponse createDraft(SignedInAccount account) {
        var draft = Order.draftFor(account.clientId(), account.id());
        return OrderResponse.of(orders.save(draft));
    }

    @Transactional(readOnly = true)
    public OrderResponse find(Long id, SignedInAccount account) {
        if (!account.hasCompany()) {
            throw new NoCompanyException();
        }
        return orders.findById(id)
                .filter(order -> order.belongsTo(account.clientId()))
                .map(OrderResponse::of)
                .orElseThrow(OrderNotFoundException::new);
    }
}
