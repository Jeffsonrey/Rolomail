package com.rolomail.store;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.rolomail.TestcontainersConfiguration;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;

/** ROL-23 "done when": the franchise stores are in the database after the Flyway migrations run. */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
class StoreSeedDataTests {

    @Autowired
    private JdbcTemplate jdbc;

    @Test
    void flywaySeedsTheSixActiveStores() {
        var cities = jdbc.queryForList("SELECT city FROM store WHERE active", String.class);

        assertThat(cities).containsExactlyInAnyOrder(
                "Greenfield Park", "Longueuil", "Boucherville",
                "Saint-Bruno-de-Montarville", "Brossard", "Beloeil");
    }

    @Test
    void everyStoreHasCoordinatesForNearestStoreSorting() {
        var missing = jdbc.queryForObject(
                "SELECT COUNT(*) FROM store WHERE latitude IS NULL OR longitude IS NULL", Integer.class);

        assertThat(missing).isZero();
    }

    // The database itself must refuse a store without a phone or postal code,
    // so no store added later (by the app or a migration) can miss them.
    @Test
    void databaseRefusesAStoreWithoutPhoneNumber() {
        assertThatThrownBy(() -> insertStore(null, "J4Y 0B3"))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("phone_number");
    }

    @Test
    void databaseRefusesAStoreWithoutPostalCode() {
        assertThatThrownBy(() -> insertStore("450-000-0000", null))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("postal_code");
    }

    private void insertStore(String phoneNumber, String postalCode) {
        jdbc.update("""
                INSERT INTO store (name, phone_number, street, city, postal_code, latitude, longitude)
                VALUES ('Test store', ?, '1 test street', 'Brossard', ?, 45.5, -73.5)
                """, phoneNumber, postalCode);
    }
}
