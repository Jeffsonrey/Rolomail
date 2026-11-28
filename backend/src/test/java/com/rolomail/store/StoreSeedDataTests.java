package com.rolomail.store;

import static org.assertj.core.api.Assertions.assertThat;

import com.rolomail.TestcontainersConfiguration;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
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

    @Test
    void everyStoreHasAPhoneAndPostalCode() {
        var missing = jdbc.queryForObject(
                "SELECT COUNT(*) FROM store WHERE phone_number IS NULL OR postal_code IS NULL", Integer.class);

        assertThat(missing).isZero();
    }
}
