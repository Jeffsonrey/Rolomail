package com.rolomail.product;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ProductRepository extends JpaRepository<Product, Long> {
    @Query("""
            select new com.rolomail.product.ProductCatalogItem(
                product.id, product.name, product.styleNumber, product.category, product.basePrice,
                product.imageVersion, product.embroideryPlace, product.standardDiscount, product.active,
                product.description)
            from Product product
            order by product.name asc
            """)
    List<ProductCatalogItem> findCatalogByOrderByNameAsc();

    @Query("""
            select new com.rolomail.product.ProductCatalogItem(
                product.id, product.name, product.styleNumber, product.category, product.basePrice,
                product.imageVersion, product.embroideryPlace, product.standardDiscount, product.active,
                product.description)
            from Product product
            where product.active = true
            order by product.name asc
            """)
    List<ProductCatalogItem> findActiveCatalogByOrderByNameAsc();

    @Query("""
            select new com.rolomail.product.ProductCatalogItem(
                product.id, product.name, product.styleNumber, product.category, product.basePrice,
                product.imageVersion, product.embroideryPlace, product.standardDiscount, product.active,
                product.description)
            from Product product
            where (:name = '' or lower(product.name) like lower(concat('%', :name, '%')) escape '\\')
              and (:category = '' or product.category = :category)
              and (:active is null or product.active = :active)
            order by product.name asc
            """)
    List<ProductCatalogItem> searchCatalog(
            @Param("name") String name,
            @Param("category") String category,
            @Param("active") Boolean active);

    @Query("""
            select new com.rolomail.product.ProductCatalogSize(product.id, key(sizePrice), value(sizePrice))
            from Product product join product.sizePrices sizePrice
            where product.id in :productIds
            """)
    List<ProductCatalogSize> findCatalogSizes(@Param("productIds") List<Long> productIds);

    @Query("""
            select new com.rolomail.product.ProductCatalogColour(product.id, colour)
            from Product product join product.colours colour
            where product.id in :productIds
            """)
    List<ProductCatalogColour> findCatalogColours(@Param("productIds") List<Long> productIds);

    boolean existsByStyleNumberIgnoreCase(String styleNumber);

    boolean existsByStyleNumberIgnoreCaseAndIdNot(String styleNumber, Long id);
}
