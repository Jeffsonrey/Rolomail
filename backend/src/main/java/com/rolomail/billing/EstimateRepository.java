package com.rolomail.billing;

import org.springframework.data.jpa.repository.JpaRepository;

interface EstimateRepository extends JpaRepository<Estimate, Long> {
}
