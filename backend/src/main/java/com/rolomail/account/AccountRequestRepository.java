package com.rolomail.account;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
class AccountRequestRepository {
    private final JdbcTemplate jdbc;

    AccountRequestRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    boolean insertIfAvailable(AccountRequestController.Submission request) {
        // BR-18: the partial unique index also handles concurrent guest submissions.
        return jdbc.update("""
                INSERT INTO account_request (company_name, contact_name, email, phone, address)
                SELECT ?, ?, LOWER(?), ?, ?
                WHERE NOT EXISTS (SELECT 1 FROM app_user WHERE LOWER(email) = LOWER(?))
                ON CONFLICT (LOWER(email)) WHERE status = 'PENDING' DO NOTHING
                """, request.companyName().strip(), request.contactName().strip(), request.email(),
                request.phone().replaceAll("\\D", ""), request.address(), request.email()) == 1;
    }
}
