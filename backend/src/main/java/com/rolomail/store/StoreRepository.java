package com.rolomail.store;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

interface StoreRepository extends JpaRepository<Store, Long> {

    List<Store> findByActiveTrueOrderByNameAsc();

    boolean existsByIdAndActiveTrue(Long id);
}
