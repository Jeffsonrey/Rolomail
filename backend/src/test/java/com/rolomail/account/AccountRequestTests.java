package com.rolomail.account;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.rolomail.TestcontainersConfiguration;
import com.rolomail.client.Coordinates;
import com.rolomail.client.GeocodingClient;
import java.math.BigDecimal;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;

@SpringBootTest
@Import(TestcontainersConfiguration.class)
@Transactional
class AccountRequestTests {
    @Autowired WebApplicationContext context;
    @Autowired JdbcTemplate jdbc;
    @MockitoBean GeocodingClient geocoding;

    private static final String BODY = """
            {"companyName":"ABC","contactName":"Julie","email":"Guest@example.ca",
             "phone":"450 555 0123","address":"123 Main"}
            """;

    private ResultActions submit(String body, int expected) throws Exception {
        return MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build()
                .perform(post("/api/account-requests").contentType("application/json").content(body))
                .andExpect(status().is(expected));
    }

    @Test
    void rejectsAnEmailClaimedWhileGeocoding() throws Exception {
        // Simulate a competing submission between the early check and the atomic insert.
        when(geocoding.lookupAddress("123 Main")).thenAnswer(invocation -> {
            jdbc.update("""
                    INSERT INTO account_request (company_name, contact_name, email, phone, address)
                    VALUES ('Other', 'Jane', 'GUEST@example.ca', '4505550123', '456 Main')
                    """);
            return Optional.empty();
        });

        submit(BODY, 409).andExpect(jsonPath("$.code").value("duplicate_email"));
        assertThat(jdbc.queryForList("""
                SELECT company_name FROM account_request WHERE lower(email) = 'guest@example.ca'
                """, String.class)).containsExactly("Other");
    }

    @Test
    void preservesAddressWhenLookupFailsAndRetriesOnNextEligibleSave() throws Exception {
        String address = "825 rue Saint-Laurent Ouest, local 71, Montréal, qc h1a1a1";
        var coordinates = new Coordinates(new BigDecimal("45.500000"), new BigDecimal("-73.500000"));
        when(geocoding.lookupAddress(address)).thenReturn(Optional.empty()).thenReturn(Optional.of(coordinates));
        String body = BODY.replace("123 Main", address);
        submit(body, 201).andExpect(jsonPath("$.geocodingWarning").value(true));
        String sql = "SELECT address, latitude, longitude FROM account_request WHERE status = 'PENDING' AND email = 'guest@example.ca'";
        assertThat(jdbc.queryForMap(sql)).containsEntry("address", address)
                .containsEntry("latitude", null).containsEntry("longitude", null);
        submit(body, 409);
        jdbc.update("UPDATE account_request SET status = 'DECLINED' WHERE email = 'guest@example.ca'");
        submit(body, 201).andExpect(jsonPath("$.geocodingWarning").value(false));
        assertThat(jdbc.queryForMap(sql)).containsEntry("address", address)
                .containsEntry("latitude", coordinates.latitude()).containsEntry("longitude", coordinates.longitude());
    }

    @Test
    void savesPendingAndOnlyBlocksPendingRequests() throws Exception {
        submit(BODY, 201);
        assertThat(jdbc.queryForMap("SELECT status, phone FROM account_request WHERE email = 'guest@example.ca'"))
                .containsEntry("status", "PENDING").containsEntry("phone", "4505550123");
        submit(BODY.replace("Guest", "guest"), 409);
        jdbc.update("UPDATE account_request SET status = 'DECLINED' WHERE email = 'guest@example.ca'");
        submit(BODY, 201);
    }

    @Test
    void blocksExistingAccountRegardlessOfCase() throws Exception {
        jdbc.update("INSERT INTO app_user (name, email, role) VALUES ('Julie', 'guest@example.ca', 'ADMINISTRATOR')");
        submit(BODY, 409);
        verifyNoInteractions(geocoding);
    }

    @Test
    void rejectsMarkupControlsAndMalformedEmailsBeforeSaving() throws Exception {
        for (String value : new String[]{"ABC", "Julie", "123 Main"}) {
            submit(BODY.replace(value, "<script>alert(1)</script>"), 400);
            submit(BODY.replace(value, "first\\nsecond"), 400);
            submit(BODY.replace(value, "first\\u0000second"), 400);
        }
        submit(BODY.replace("Guest", "first..last"), 400);
        submit(BODY.replace("Guest", "<guest>"), 400);
        submit(BODY.replace("example.ca", "-example.ca"), 400);
        submit(BODY.replace("example.ca", "mail..example.ca"), 400);
        submit(BODY.replace("example.ca", "example.ca."), 400);
        submit(BODY.replace("example.ca", "sub.".repeat(5000) + "example.ca"), 400);
        assertThat(jdbc.queryForObject(
                "SELECT count(*) FROM account_request WHERE email = 'guest@example.ca'", Long.class)).isZero();
    }

    @Test
    void acceptsEmailWithMultipleDomainLabels() throws Exception {
        submit(BODY.replace("example.ca", "mail.example.ca"), 201);
    }

    @Test
    void preservesAccentsAndBusinessPunctuation() throws Exception {
        submit(BODY.replace("ABC", "L’Équipeur & Smith's Sons")
                .replace("Julie", "Julie O'Neil")
                .replace("123 Main", "123, rue de l'Église, Montréal")
                .replace("Guest", "Guest+sales"), 201);
        assertThat(jdbc.queryForMap("""
                SELECT company_name, contact_name, address FROM account_request
                WHERE email = 'guest+sales@example.ca'
                """)).containsEntry("company_name", "L’Équipeur & Smith's Sons")
                .containsEntry("contact_name", "Julie O'Neil")
                .containsEntry("address", "123, rue de l'Église, Montréal");
    }

    @Test
    void rejectsInvalidFields() throws Exception {
        for (String value : new String[]{"ABC", "Julie", "Guest@example.ca", "450 555 0123", "123 Main"}) {
            submit(BODY.replace(value, " "), 400);
        }
        submit(BODY.replace("example.ca", "abc"), 400);
        submit(BODY.replace("0123", "01"), 400);
    }
}
