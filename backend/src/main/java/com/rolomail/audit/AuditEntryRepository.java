package com.rolomail.audit;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AuditEntryRepository extends JpaRepository<AuditEntry, Long> {

    List<AuditEntry> findByTargetTypeAndTargetIdOrderByOccurredAtAsc(String targetType, Long targetId);
}
