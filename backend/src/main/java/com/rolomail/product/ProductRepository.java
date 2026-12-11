package com.rolomail.product;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ProductRepository extends JpaRepository<Product, Long> {
    long countByIdIn(List<Long> ids);

    List<Product> findAllByOrderByNameAsc();

    List<Product> findAllByActiveTrueOrderByNameAsc();

    @Query("""
            select product from Product product
            where (:name = '' or lower(product.name) like lower(concat('%', :name, '%')) escape '\\')
              and (:category = '' or product.category = :category)
              and (:active is null or product.active = :active)
            order by product.name asc
            """)
    List<Product> search(
            @Param("name") String name,
            @Param("category") String category,
            @Param("active") Boolean active);

    boolean existsByStyleNumberIgnoreCase(String styleNumber);

    boolean existsByStyleNumberIgnoreCaseAndIdNot(String styleNumber, Long id);
}
