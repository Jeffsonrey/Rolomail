package com.rolomail.audit;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Records a change in the audit log (BR-15). Call it inside the transaction of the change itself:
 * if the change is rolled back, its audit line is rolled back too, so the log never lists a change that did not happen.
 */
@Service
public class AuditLog {

    private final AuditEntryRepository entries;

    public AuditLog(AuditEntryRepository entries) {
        this.entries = entries;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void record(Long actorId, String actorEmail, String action, String targetType, Long targetId, String details) {
        entries.save(new AuditEntry(actorId, actorEmail, action, targetType, targetId, details));
    }
}
