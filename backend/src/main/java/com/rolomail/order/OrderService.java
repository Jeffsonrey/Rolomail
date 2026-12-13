package com.rolomail.order;

import com.rolomail.account.SignedInAccount;
import com.rolomail.store.StoreService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Drafts of the signed-in Business Client's company. The company always comes from the signed-in account,
 * never from the request, so a client can neither create nor read an order of another company.
 */
@Service
public class OrderService {

    private final OrderRepository orders;
    private final StoreService stores;

    public OrderService(OrderRepository orders, StoreService stores) {
        this.orders = orders;
        this.stores = stores;
    }

    @Transactional
    public OrderResponse createDraft(SignedInAccount account) {
        var draft = Order.draftFor(account.clientId(), account.id());
        return OrderResponse.of(orders.save(draft));
    }

    @Transactional(readOnly = true)
    public OrderResponse find(Long id, SignedInAccount account) {
        return OrderResponse.of(ownOrder(id, account));
    }

    /**
     * Keeps the pick-up store on a draft of the company (ROL-28). The store must be one of the active franchise
     * stores; the id sent by the app is checked here, never trusted.
     */
    @Transactional
    public OrderResponse choosePickUpStore(Long id, Long storeId, SignedInAccount account) {
        var order = ownOrder(id, account);
        if (storeId != null && !stores.isActive(storeId)) {
            throw new StoreNotFoundException();
        }
        order.choosePickUpStore(storeId);
        return OrderResponse.of(order);
    }

    private Order ownOrder(Long id, SignedInAccount account) {
        if (!account.hasCompany()) {
            throw new NoCompanyException();
        }
        return orders.findById(id)
                .filter(order -> order.belongsTo(account.clientId()))
                .orElseThrow(OrderNotFoundException::new);
    }
}
