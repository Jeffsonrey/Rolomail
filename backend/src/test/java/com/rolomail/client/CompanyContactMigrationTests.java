package com.rolomail.client;

import static org.assertj.core.api.Assertions.assertThat;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/** An existing V22 database must upgrade in order; testing only a fresh database misses an old migration number. */
@Testcontainers
class CompanyContactMigrationTests {
    @Container
    private static final PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:17-alpine");

    @Test
    void upgradesAnExistingV22DatabaseWithoutOutOfOrderOrLosingContactData() {
        var dataSource = new DriverManagerDataSource(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword());
        Flyway.configure().dataSource(dataSource).locations("classpath:db/migration")
                .outOfOrder(false).target("22").load().migrate();
        var jdbc = new JdbcTemplate(dataSource);
        assertThat(jdbc.queryForObject("""
                SELECT COUNT(*) FROM information_schema.columns
                WHERE table_schema = 'public' AND table_name IN ('client', 'contact_information')
                  AND column_name = 'version'
                """, Integer.class)).isZero();
        Long companyId = jdbc.queryForObject("""
                INSERT INTO client (company_name, contact_name) VALUES ('Existing Company', 'Existing Contact') RETURNING id
                """, Long.class);
        jdbc.update("""
                INSERT INTO contact_information (client_id, email, phone_number, street, city, province, postal_code)
                VALUES (?, 'existing@example.ca', '450-555-0100', '100 Main Street', 'Longueuil', 'QC', 'J4K 2V1')
                """, companyId);

        var upgraded = Flyway.configure().dataSource(dataSource).locations("classpath:db/migration")
                .outOfOrder(false).target("24").load();
        upgraded.migrate();
        upgraded.validate();

        assertThat(upgraded.info().current().getVersion().getVersion()).isEqualTo("24");
        assertThat(jdbc.queryForObject("SELECT version FROM client WHERE id = ?", Long.class, companyId)).isZero();
        assertThat(jdbc.queryForObject("SELECT version FROM contact_information WHERE client_id = ?", Long.class, companyId)).isZero();
        assertThat(jdbc.queryForObject("SELECT contact_name FROM client WHERE id = ?", String.class, companyId))
                .isEqualTo("Existing Contact");
        assertThat(jdbc.queryForObject("SELECT email FROM contact_information WHERE client_id = ?", String.class, companyId))
                .isEqualTo("existing@example.ca");
    }
}
