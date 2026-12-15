package com.rolomail.account;

import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.rolomail.TestcontainersConfiguration;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;

/** V3 migration: the database itself keeps one known role per account and one account per email. */
@SpringBootTest
@Import({TestcontainersConfiguration.class, TestTokens.class})
class AppUserTableTests {

    @Autowired
    private JdbcTemplate jdbc;

    @BeforeEach
    void emptyTable() {
        jdbc.update("DELETE FROM app_user");
    }

    @Test
    void refusesARoleThatDoesNotExist() {
        assertThatThrownBy(() -> insert("a@rolomail.test", "MANAGER"))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("app_user_role_check");
    }

    @Test
    void refusesTheSameEmailTwiceWhateverTheCapitals() {
        insert("julie@rolomail.test", "BUSINESS_CLIENT");

        assertThatThrownBy(() -> insert("Julie@RoloMail.test", "ADMINISTRATOR"))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("app_user_email_unique");
    }

    @Test
    void refusesAPreferredLanguageOutsideENAndFR() {
        assertThatThrownBy(() -> jdbc.update(
                "INSERT INTO app_user (name, email, role, preferred_language) VALUES ('Test', 'lang@rolomail.test', 'ADMINISTRATOR', 'DE')"))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("app_user_preferred_language_check");
    }

    private void insert(String email, String role) {
        jdbc.update("INSERT INTO app_user (name, email, role) VALUES ('Test', ?, ?)", email, role);
    }
}
