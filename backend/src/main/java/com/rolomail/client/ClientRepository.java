package com.rolomail.client;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

public interface ClientRepository extends JpaRepository<Client, Long> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select client from Client client where client.id = :id")
    Optional<Client> findForUpdate(Long id);

    @Query(value = "SELECT COUNT(*) FROM product WHERE id IN (:productIds)", nativeQuery = true)
    long countExistingPricingProducts(Set<Long> productIds);

    List<Client> findAllByOrderByCompanyNameAsc();

    List<Client> findByCompanyNameContainingIgnoreCaseOrderByCompanyNameAsc(String companyName);

    boolean existsByContactInformation_EmailIgnoreCase(String email);

    boolean existsByContactInformation_EmailIgnoreCaseAndIdNot(String email, Long id);
}
