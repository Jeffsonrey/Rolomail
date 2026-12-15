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
                String browser = switch (token) {
                    case "company-e2e-chromium" -> "chromium";
                    case "company-e2e-webkit" -> "webkit";
                    default -> throw new BadJwtException("Unknown browser test token");
                };
                return Jwt.withTokenValue(token).header("alg", "none").subject("auth0|company-e2e-" + browser)
                        .claim(AccountAuthenticationConverter.EMAIL_CLAIM, "company-e2e-" + browser + "@rolomail.test")
                        .issuedAt(Instant.now()).expiresAt(Instant.now().plusSeconds(3600)).build();
            };
        }

        @Bean
        @Primary
        GeocodingClient browserGeocoding() {
            return contact -> Optional.of(new Coordinates(new BigDecimal("45.500000"), new BigDecimal("-73.500000")));
        }

        @Bean
        ApplicationRunner seedBrowserCompanies(ClientRepository clients, AppUserRepository users) {
            return args -> {
                for (String browser : new String[]{"chromium", "webkit"}) {
                    String email = "company-e2e-" + browser + "@rolomail.test";
                    Client company = clients.saveAndFlush(new Client("Browser Company " + browser, "Julie Tremblay",
                            "Private staff note", null, new ContactInformation(email, "450-555-0100", "100 Main Street",
                            "Longueuil", "QC", "J4K 2V1", new BigDecimal("45.500000"), new BigDecimal("-73.500000"))));
                    users.save(new AppUser("Julie Tremblay", email, Role.BUSINESS_CLIENT, true, company.getId()));
                }
            };
        }
    }
}
