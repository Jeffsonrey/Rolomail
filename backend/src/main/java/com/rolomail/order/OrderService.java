package com.rolomail.order;

import com.rolomail.account.SignedInAccount;
import com.rolomail.client.ClientRepository;
import com.rolomail.product.ProductRepository;
import com.rolomail.store.StoreService;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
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
    private final ProductRepository products;
    private final ClientRepository clients;

    public OrderService(OrderRepository orders, StoreService stores, ProductRepository products,
            ClientRepository clients) {
        this.orders = orders;
        this.stores = stores;
        this.products = products;
        this.clients = clients;
    }

    /**
     * Starts the company's draft, or gives back the one it already has, so a company keeps a single needs sheet
     * (ROL-74). The company row is locked first: when two colleagues add their first product at the same time, the
     * second waits for the first draft, finds it and gets the same one.
     */
    @Transactional
    public OrderResponse createDraft(SignedInAccount account) {
        if (!account.hasCompany()) {
            throw new NoCompanyException();
        }
        clients.findForUpdate(account.clientId());
        var draft = orders.findFirstByClientIdAndStatusOrderByUpdatedAtDescIdDesc(account.clientId(), OrderStatus.DRAFT)
                .orElseGet(() -> orders.save(Order.draftFor(account.clientId(), account.id())));
        return response(draft);
    }

    @Transactional(readOnly = true)
    public OrderResponse find(Long id, SignedInAccount account) {
        return response(ownOrder(id, account));
    }

    /**
     * The needs sheet the company is preparing, so the client can reopen it (ROL-74, first criterion). Any account
     * of the company finds the same draft; none yet answers {@link OrderNotFoundException}.
     */
    @Transactional(readOnly = true)
    public OrderResponse currentDraft(SignedInAccount account) {
        if (!account.hasCompany()) {
            throw new NoCompanyException();
        }
        return orders.findFirstByClientIdAndStatusOrderByUpdatedAtDescIdDesc(account.clientId(), OrderStatus.DRAFT)
                .map(this::response)
                .orElseThrow(OrderNotFoundException::new);
    }

    /**
     * Adds a product to a draft of the company (ROL-74). Everything is checked here, never trusted: the product
     * exists and is active (BR-13), the size and colour are the product's, the quantity and notes are within limits.
     * The embroidery place is not taken from the request; it is the product's (BR-20).
     */
    @Transactional
    public OrderResponse addItem(Long id, AddItemRequest request, SignedInAccount account) {
        var order = ownOrder(id, account);
        var product = request.productId() == null ? null : products.findById(request.productId())
                .map(OrderableProduct::of)
                .orElse(null);
        if (product == null) {
            throw new ProductNotFoundException();
        }
        order.addItem(product, request.size(), request.colour(), request.quantity(), request.notes());
        return response(orders.save(order));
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
        return response(order);
    }

    private OrderResponse response(Order order) {
        var productIds = order.getItems().stream().map(OrderItem::getProductId).distinct().toList();
        Map<Long, OrderableProduct> byId = productIds.isEmpty() ? Map.of() : products.findAllById(productIds).stream()
                .map(OrderableProduct::of)
                .collect(Collectors.toMap(OrderableProduct::id, Function.identity()));
        return OrderResponse.of(order, byId);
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
