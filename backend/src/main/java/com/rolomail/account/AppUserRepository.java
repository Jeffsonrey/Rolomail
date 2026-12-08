package com.rolomail.account;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AppUserRepository extends JpaRepository<AppUser, Long> {

    Optional<AppUser> findByAuth0Id(String auth0Id);

    Optional<AppUser> findByEmailIgnoreCase(String email);

    boolean existsByEmailIgnoreCase(String email);

    List<CompanyPerson> findByClientIdAndActiveTrueOrderByNameAscEmailAsc(Long clientId);

    List<AppUser> findAllByOrderByNameAscIdAsc();
}
