package com.rolomail.order;

import jakarta.persistence.LockModeType;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

public interface OrderRepository extends JpaRepository<Order, Long> {

    /** The needs sheet a company reopens (ROL-74): its most recently changed order with this status. */
    Optional<Order> findFirstByClientIdAndStatusOrderByUpdatedAtDescIdDesc(Long clientId, OrderStatus status);

    /**
     * The order, locked until the transaction ends (ROL-29): when the same order is placed twice at the same time,
     * the second call waits, then finds it SUBMITTED and is refused with the first number.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select o from Order o where o.id = :id")
    Optional<Order> findForUpdate(Long id);
}
