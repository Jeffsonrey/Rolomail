package com.rolomail.order;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

/**
 * Order aggregate (System Document, UC-17 Place Order with UC-04 Set Needs). It starts as a DRAFT, the needs
 * sheet of one company, and only the people of that company may see it.
 */
@Entity
@Table(name = "customer_order")
public class Order {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** The company (client of UC-01) the order belongs to. */
    @Column(name = "client_id", nullable = false)
    private Long clientId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private OrderStatus status;

    /** The store where the order is picked up (BR-19); chosen on the draft before it is placed (ROL-28). */
    @Column(name = "pick_up_store_id")
    private Long pickUpStoreId;

    @Column(name = "created_by", nullable = false)
    private Long createdBy;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @OneToMany(mappedBy = "order", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<OrderItem> items = new ArrayList<>();

    protected Order() {
        // for JPA
    }

    private Order(Long clientId, Long createdBy) {
        this.clientId = clientId;
        this.createdBy = createdBy;
        this.status = OrderStatus.DRAFT;
        this.createdAt = Instant.now();
        this.updatedAt = this.createdAt;
    }

    /** A new, empty draft of a company, started by one of its Business Client accounts. */
    static Order draftFor(Long clientId, Long createdBy) {
        if (clientId == null) {
            throw new NoCompanyException();
        }
        return new Order(clientId, createdBy);
    }

    /** Only the people of the company see its orders (ROL-26, fourth criterion). */
    boolean belongsTo(Long companyId) {
        return clientId.equals(companyId);
    }

    /** The client picks the order up in this store (BR-19, ROL-28 first criterion). */
    void choosePickUpStore(Long storeId) {
        if (storeId == null) {
            throw new PickUpStoreRequiredException();
        }
        this.pickUpStoreId = storeId;
        this.updatedAt = Instant.now();
    }

    /**
     * Adds a product to the needs sheet (ROL-74). Only a DRAFT takes new lines, an inactive product is refused
     * (BR-13), and the size, colour, quantity and notes are checked against the product. The embroidery place is
     * not a parameter: it stays the one of the product (BR-20).
     */
    OrderItem addItem(OrderableProduct product, String size, String colour, BigDecimal quantity, String notes) {
        if (status != OrderStatus.DRAFT) {
            throw new OrderNotDraftException();
        }
        if (!product.active()) {
            throw new ProductInactiveException();
        }
        var item = new OrderItem(this, product.id(), NeedItem.checked(product, size, colour, quantity, notes));
        items.add(item);
        this.updatedAt = Instant.now();
        return item;
    }

    /**
     * BR-19: an order without a pick-up store cannot be placed (ROL-28, second criterion).
     * The place-order step (ROL-29) calls this before it changes the status.
     */
    void ensureReadyToPlace() {
        if (pickUpStoreId == null) {
            throw new PickUpStoreRequiredException();
        }
    }

    public Long getId() {
        return id;
    }

    public Long getClientId() {
        return clientId;
    }

    public OrderStatus getStatus() {
        return status;
    }

    public Long getPickUpStoreId() {
        return pickUpStoreId;
    }

    public Long getCreatedBy() {
        return createdBy;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public List<OrderItem> getItems() {
        return List.copyOf(items);
    }
}
