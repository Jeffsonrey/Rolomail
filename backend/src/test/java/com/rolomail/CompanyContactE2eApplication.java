package com.rolomail;

import com.rolomail.account.AccountAuthenticationConverter;
import com.rolomail.account.AppUser;
import com.rolomail.account.AppUserRepository;
import com.rolomail.account.Role;
import com.rolomail.client.Client;
import com.rolomail.client.ClientRepository;
import com.rolomail.client.ContactInformation;
import com.rolomail.client.Coordinates;
import com.rolomail.client.GeocodingClient;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.Optional;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.jwt.BadJwtException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;

/** Browser integration server: real API/security/database, fake external services, disposable PostgreSQL.
 * This entry point and its token decoder exist only on the test classpath, never in the production JAR. */
public class CompanyContactE2eApplication {
    public static void main(String[] args) {
        SpringApplication.from(RoloMailApplication::main)
                .with(TestcontainersConfiguration.class, BrowserFixtures.class)
                .run("--server.port=8181", "--server.address=127.0.0.1");
    }

    @TestConfiguration(proxyBeanMethods = false)
    static class BrowserFixtures {
        @Bean
        JwtDecoder browserTokens() {
            return token -> {
                String email = switch (token) {
                    case "company-e2e-chromium" -> "company-e2e-chromium@rolomail.test";
                    case "company-e2e-webkit" -> "company-e2e-webkit@rolomail.test";
                    case "history-e2e-chromium" -> "history-e2e-chromium@rolomail.test";
                    case "history-e2e-webkit" -> "history-e2e-webkit@rolomail.test";
                    default -> throw new BadJwtException("Unknown browser test token");
                };
                return Jwt.withTokenValue(token).header("alg", "none").subject("auth0|" + token)
                        .claim(AccountAuthenticationConverter.EMAIL_CLAIM, email)
                        .issuedAt(Instant.now()).expiresAt(Instant.now().plusSeconds(3600)).build();
            };
        }

        @Bean
        @Primary
        GeocodingClient browserGeocoding() {
            return contact -> Optional.of(new Coordinates(new BigDecimal("45.500000"), new BigDecimal("-73.500000")));
        }

        @Bean
        ApplicationRunner seedBrowserCompanies(ClientRepository clients, AppUserRepository users, JdbcTemplate jdbc) {
            return args -> {
                for (String browser : new String[]{"chromium", "webkit"}) {
                    String email = "company-e2e-" + browser + "@rolomail.test";
                    Client company = clients.saveAndFlush(new Client("Browser Company " + browser, "Julie Tremblay",
                            "Private staff note", null, new ContactInformation(email, "450-555-0100", "100 Main Street",
                            "Longueuil", "QC", "J4K 2V1", new BigDecimal("45.500000"), new BigDecimal("-73.500000"))));
                    users.save(new AppUser("Julie Tremblay", email, Role.BUSINESS_CLIENT, true, company.getId()));
                    seedHistory(browser, clients, users, jdbc);
                }
            };
        }

        private void seedHistory(String browser, ClientRepository clients, AppUserRepository users, JdbcTemplate jdbc) {
            users.saveAndFlush(new AppUser("History Sales", "history-e2e-" + browser + "@rolomail.test",
                    Role.SALES_REPRESENTATIVE, true, null));
            Client company = clients.saveAndFlush(new Client("History Company " + browser, "Casey Roy", null,
                    new BigDecimal("250.00"), new ContactInformation("history-" + browser + "@example.ca",
                    "450-555-0200", "200 Main Street", "Longueuil", "QC", "J4K 2V1",
                    new BigDecimal("45.5"), new BigDecimal("-73.5"))));
            var person = users.saveAndFlush(new AppUser("Casey Roy", "casey-" + browser + "@example.ca",
                    Role.BUSINESS_CLIENT, true, company.getId()));
            // These are fixture rows in disposable PostgreSQL; all browser history reads use the real API.
            for (int i = 1; i <= 2; i++) {
                jdbc.update("""
                        INSERT INTO customer_order (client_id, created_by, status, order_number, created_at, updated_at, submitted_at)
                        VALUES (?, ?, ?, ?, ?::timestamptz, ?::timestamptz, ?::timestamptz)
                        """, company.getId(), person.getId(), i == 1 ? "READY" : "SUBMITTED",
                        "ORD-2026-" + ((browser.equals("chromium") ? 700 : 800) + i), "2026-12-1" + i + "T12:00:00Z",
                        "2026-12-1" + i + "T12:00:00Z", "2026-12-1" + i + "T12:00:00Z");
            }
            jdbc.update("""
                    INSERT INTO customer_order (client_id, created_by, status, created_at, updated_at)
                    VALUES (?, ?, 'DRAFT', '2026-12-13T12:00:00Z', '2026-12-13T12:00:00Z')
                    """, company.getId(), person.getId());
        }
    }
}
