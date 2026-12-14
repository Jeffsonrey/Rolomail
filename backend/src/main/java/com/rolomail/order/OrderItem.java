package com.rolomail.order;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

/**
 * One line of the needs sheet (System Document: NeedItem): a product, a size, a colour, how many and the client's
 * notes (ROL-74). The embroidery place is not kept here: it is read from the product (BR-20).
 */
@Entity
@Table(name = "order_item")
public class OrderItem {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "order_id", nullable = false)
    private Order order;

    @Column(name = "product_id", nullable = false)
    private Long productId;

    @Column(nullable = false)
    private String size;

    @Column(length = 40)
    private String colour;

    @Column(nullable = false)
    private int quantity;

    @Column(length = 500)
    private String notes;

    protected OrderItem() {
        // for JPA
    }

    OrderItem(Order order, Long productId, NeedItem item) {
        this.order = order;
        this.productId = productId;
        this.size = item.size();
        this.colour = item.colour();
        this.quantity = item.quantity();
        this.notes = item.notes();
    }

    public Long getId() {
        return id;
    }

    public Long getProductId() {
        return productId;
    }

    public String getSize() {
        return size;
    }

    public String getColour() {
        return colour;
    }

    public int getQuantity() {
        return quantity;
    }

    public String getNotes() {
        return notes;
    }
}
