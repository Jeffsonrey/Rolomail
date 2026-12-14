package com.rolomail.order;

import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface OrderRepository extends JpaRepository<Order, Long> {

    /** The needs sheet a company reopens (ROL-74): its most recently changed order with this status. */
    Optional<Order> findFirstByClientIdAndStatusOrderByUpdatedAtDescIdDesc(Long clientId, OrderStatus status);
}
