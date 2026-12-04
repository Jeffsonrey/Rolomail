package com.rolomail.client;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.rolomail.TestcontainersConfiguration;
import java.math.BigDecimal;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.context.annotation.Import;
import tools.jackson.databind.json.JsonMapper;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class ClientApiIntegrationTests {

    @Autowired private MockMvc mockMvc;
    @Autowired private JsonMapper objectMapper;
    @Autowired private JdbcTemplate jdbc;
    @MockitoBean private GeocodingClient geocodingClient;

    @BeforeEach
    void clearClients() {
        jdbc.update("DELETE FROM contact_information");
        jdbc.update("DELETE FROM client");
    }

    @Test
    void createsListsSearchesAndUpdatesClient() throws Exception {
        when(geocodingClient.findCoordinates(any()))
                .thenReturn(Optional.of(new Coordinates(new BigDecimal("45.500000"), new BigDecimal("-73.500000"))));

        String response = mockMvc.perform(post("/clients")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(request("Acme Construction", "contact@acme.ca", "100.00")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.priceLevel").value("STANDARD"))
                .andExpect(jsonPath("$.latitude").value(45.5))
                .andExpect(jsonPath("$.geocodingWarning").value(false))
                .andReturn().getResponse().getContentAsString();
        long id = objectMapper.readTree(response).get("id").asLong();

        mockMvc.perform(get("/clients").param("search", "construction"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].companyName").value("Acme Construction"));
        mockMvc.perform(get("/clients"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].companyName").value("Acme Construction"));
        mockMvc.perform(get("/clients/{id}", id))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.approvedCredit").value(100.0));

        mockMvc.perform(put("/clients/{id}", id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(request("Acme Workwear", "contact@acme.ca", "0.00")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.companyName").value("Acme Workwear"))
                .andExpect(jsonPath("$.priceLevel").value("STANDARD"))
                .andExpect(jsonPath("$.approvedCredit").value(0.0))
                .andExpect(jsonPath("$.latitude").value(45.5));
    }

    @Test
    void rejectsDuplicateEmailWithoutCaseSensitivity() throws Exception {
        when(geocodingClient.findCoordinates(any())).thenReturn(Optional.empty());
        mockMvc.perform(post("/clients").contentType(MediaType.APPLICATION_JSON)
                .content(request("First Company", "person@example.ca", null)))
                .andExpect(status().isCreated());

        mockMvc.perform(post("/clients").contentType(MediaType.APPLICATION_JSON)
                        .content(request("Second Company", "PERSON@EXAMPLE.CA", null)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("duplicateEmail"))
                .andExpect(jsonPath("$.fieldErrors.email").value("duplicateEmail"));
    }

    @Test
    void rejectsMissingRequiredFieldsAndNegativeCredit() throws Exception {
        String missingCompany = request("", "person@example.ca", null);
        mockMvc.perform(post("/clients").contentType(MediaType.APPLICATION_JSON).content(missingCompany))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.companyName").value("required"));

        mockMvc.perform(post("/clients").contentType(MediaType.APPLICATION_JSON)
                        .content(request("Test Company", "person@example.ca", "-1.00")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.approvedCredit").value("creditNonNegative"));
    }

    @Test
    void savesClientWithoutCoordinatesWhenGeocodingHasNoResult() throws Exception {
        when(geocodingClient.findCoordinates(any())).thenReturn(Optional.empty());
        mockMvc.perform(post("/clients").contentType(MediaType.APPLICATION_JSON)
                        .content(request("No Coordinates Ltd", "contact@nocord.ca", null)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.latitude").value(nullValue()))
                .andExpect(jsonPath("$.geocodingWarning").value(true));

        Integer coordinateCount = jdbc.queryForObject(
                "SELECT COUNT(*) FROM contact_information WHERE latitude IS NOT NULL OR longitude IS NOT NULL",
                Integer.class);
        org.assertj.core.api.Assertions.assertThat(coordinateCount).isZero();
    }

    @Test
    void geocodesChangedAddressesAgainAndWarnsIfTheNewAddressCannotBeFound() throws Exception {
        when(geocodingClient.findCoordinates(any())).thenReturn(
                Optional.of(new Coordinates(new BigDecimal("45.500000"), new BigDecimal("-73.500000"))));
        String response = mockMvc.perform(post("/clients").contentType(MediaType.APPLICATION_JSON)
                        .content(request("Moving Company", "moving@example.ca", null)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        long id = objectMapper.readTree(response).get("id").asLong();
        when(geocodingClient.findCoordinates(any())).thenReturn(
                Optional.of(new Coordinates(new BigDecimal("45.600000"), new BigDecimal("-73.600000"))),
                Optional.empty());

        mockMvc.perform(put("/clients/{id}", id).contentType(MediaType.APPLICATION_JSON)
                        .content(request("Moving Company", "moving@example.ca", null, "200 Main Street")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.latitude").value(45.6))
                .andExpect(jsonPath("$.geocodingWarning").value(false));
        mockMvc.perform(put("/clients/{id}", id).contentType(MediaType.APPLICATION_JSON)
                        .content(request("Moving Company", "moving@example.ca", null, "300 Main Street")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.latitude").value(nullValue()))
                .andExpect(jsonPath("$.geocodingWarning").value(true));
    }

    @Test
    void reportsNotFoundAndAllowsFrontendPreflight() throws Exception {
        mockMvc.perform(get("/clients/9999")).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("clientNotFound"));
        mockMvc.perform(options("/clients")
                        .header("Origin", "http://localhost:4200")
                        .header("Access-Control-Request-Method", "POST"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:4200"));
    }

    private String request(String companyName, String email, String approvedCredit) throws Exception {
        return request(companyName, email, approvedCredit, "100 Main Street");
    }

    private String request(String companyName, String email, String approvedCredit, String street) throws Exception {
        return objectMapper.writeValueAsString(new ClientRequest(companyName, "Jordan Lee", email,
                "450-555-0123", street, "Longueuil", "QC", "J4K 2V1",
                "Workwear account", approvedCredit == null ? null : new BigDecimal(approvedCredit)));
    }
}
