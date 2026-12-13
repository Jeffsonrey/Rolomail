package com.rolomail.billing;

import java.util.Collection;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

interface EstimateRepository extends JpaRepository<Estimate, Long> {

    boolean existsByOrderIdAndStatusIn(Long orderId, Collection<EstimateStatus> statuses);

    Optional<Estimate> findFirstByOrderIdOrderByIdDesc(Long orderId);
}
