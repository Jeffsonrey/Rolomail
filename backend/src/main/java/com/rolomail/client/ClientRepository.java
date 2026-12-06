package com.rolomail.client;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ClientRepository extends JpaRepository<Client, Long> {

    List<Client> findAllByOrderByCompanyNameAsc();

    List<Client> findByCompanyNameContainingIgnoreCaseOrderByCompanyNameAsc(String companyName);

    boolean existsByContactInformation_EmailIgnoreCase(String email);

    boolean existsByContactInformation_EmailIgnoreCaseAndIdNot(String email, Long id);
}
