package com.rolomail.account;

import static org.assertj.core.api.Assertions.assertThat;

import com.rolomail.TestcontainersConfiguration;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;

/** The development seed (loaded by docker-compose.yml) gives one active account per role and one deactivated. */
@SpringBootTest(properties = "spring.flyway.locations=classpath:db/migration,classpath:db/dev-seed")
@Import({TestcontainersConfiguration.class, TestTokens.class})
class DevSeedAccountsTests {

    @Autowired
    private JdbcTemplate jdbc;

    @Test
    void oneActiveAccountPerRoleAndOneDeactivated() {
        var activeRoles = jdbc.queryForList("SELECT role FROM app_user WHERE active", String.class);
        var deactivated = jdbc.queryForList("SELECT email FROM app_user WHERE NOT active", String.class);

        assertThat(activeRoles).containsExactlyInAnyOrder(
                "BUSINESS_CLIENT", "SALES_REPRESENTATIVE", "EMBROIDERY_EMPLOYEE", "ADMINISTRATOR");
        assertThat(deactivated).containsExactly("inactive@rolomail.test");
    }

    /** ROL-26: the Business Client of the seed has a company, so it can start an order. */
    @Test
    void theBusinessClientIsLinkedToACompany() {
        var company = jdbc.queryForObject("""
                SELECT c.company_name FROM app_user u JOIN client c ON c.id = u.client_id
                WHERE u.email = 'client@rolomail.test'""", String.class);

        assertThat(company).isEqualTo("ABC Construction");
    }
}
