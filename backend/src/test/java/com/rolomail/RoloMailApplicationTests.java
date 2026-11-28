package com.rolomail;

import static org.assertj.core.api.Assertions.assertThat;

import javax.sql.DataSource;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;

/** Checks that the whole Spring application starts against a real PostgreSQL. */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
class RoloMailApplicationTests {

    @Autowired
    private DataSource dataSource;

    @Test
    void applicationStartsWithDatabase() throws Exception {
        try (var connection = dataSource.getConnection()) {
            assertThat(connection.isValid(2)).isTrue();
        }
    }
}
