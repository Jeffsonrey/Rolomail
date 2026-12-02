package com.rolomail.product;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

interface ProductRepository extends JpaRepository<Product, Long> {
    List<Product> findAllByOrderByNameAsc();

    List<Product> findAllByActiveTrueOrderByNameAsc();

    boolean existsByStyleNumberIgnoreCase(String styleNumber);

    boolean existsByStyleNumberIgnoreCaseAndIdNot(String styleNumber, Long id);
}
