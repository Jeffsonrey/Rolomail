package com.rolomail.client;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.rolomail.TestcontainersConfiguration;
import com.rolomail.account.AppUser;
import com.rolomail.account.AppUserRepository;
import com.rolomail.account.Role;
import com.rolomail.account.TestTokens;
import java.math.BigDecimal;
import java.util.List;
import java.util.Locale;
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
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.context.annotation.Import;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import tools.jackson.databind.json.JsonMapper;

@SpringBootTest
@AutoConfigureMockMvc
@Import({TestcontainersConfiguration.class, TestTokens.class})
class ClientApiIntegrationTests {

    @Autowired private MockMvc mockMvc;
    @Autowired private JsonMapper objectMapper;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private AppUserRepository users;
    @MockitoBean private GeocodingClient geocodingClient;

    @BeforeEach
    void clearClients() {
        jdbc.update("DELETE FROM contact_information");
        jdbc.update("DELETE FROM client");
    }

    @Test
    @Transactional
    void detailReturnsOnlyThisCompanyOrdersInStableNewestFirstOrderWithEveryStatus() throws Exception {
        long id = createClient("History Company", "history@example.ca");
        long otherId = createClient("Other Company", "other-history@example.ca");
        var person = users.saveAndFlush(new AppUser("History Contact", "history-person@example.ca",
                Role.BUSINESS_CLIENT, true, id));
        String[] statuses = {"DRAFT", "SUBMITTED", "REVIEWED", "APPROVED", "IN_PRODUCTION", "READY"};
        for (int i = 0; i < statuses.length; i++) {
            jdbc.update("""
                    INSERT INTO customer_order (client_id, created_by, status, order_number, created_at, updated_at, submitted_at)
                    VALUES (?, ?, ?, ?, '2026-12-10T12:00:00Z', '2026-12-10T12:00:00Z', ?::timestamptz)
                    """, id, person.getId(), statuses[i], i == 0 ? null : "ORD-2026-" + (100 + i),
                    i == 0 ? null : "2026-12-11T12:00:00Z");
        }
        // A higher id with an older date must follow all the newer orders.
        jdbc.update("""
                INSERT INTO customer_order (client_id, created_by, status, created_at, updated_at)
                VALUES (?, ?, 'DRAFT', '2026-12-01T12:00:00Z', '2026-12-01T12:00:00Z')
                """, id, person.getId());
        jdbc.update("INSERT INTO customer_order (client_id, created_by, status) VALUES (?, ?, 'DRAFT')",
                otherId, person.getId());

        performAsSales(get("/api/clients/{id}", id))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.companyName").value("History Company"))
                .andExpect(jsonPath("$.contactName").value("Jordan Lee"))
                .andExpect(jsonPath("$.email").value("history@example.ca"))
                .andExpect(jsonPath("$.priceLevel").value("STANDARD"))
                .andExpect(jsonPath("$.orders.length()").value(7))
                .andExpect(jsonPath("$.orders[0].orderNumber").value("ORD-2026-105"))
                .andExpect(jsonPath("$.orders[0].status").value("READY"))
                .andExpect(jsonPath("$.orders[0].createdAt").value("2026-12-10T12:00:00Z"))
                .andExpect(jsonPath("$.orders[0].submittedAt").value("2026-12-11T12:00:00Z"))
                .andExpect(jsonPath("$.orders[1].status").value("IN_PRODUCTION"))
                .andExpect(jsonPath("$.orders[2].status").value("APPROVED"))
                .andExpect(jsonPath("$.orders[3].status").value("REVIEWED"))
                .andExpect(jsonPath("$.orders[4].status").value("SUBMITTED"))
                .andExpect(jsonPath("$.orders[5].status").value("DRAFT"))
                .andExpect(jsonPath("$.orders[5].orderNumber").value(nullValue()))
                .andExpect(jsonPath("$.orders[5].submittedAt").value(nullValue()))
                .andExpect(jsonPath("$.orders[6].createdAt").value("2026-12-01T12:00:00Z"))
                .andExpect(jsonPath("$.orders[0].items").doesNotExist());
        performAsSales(get("/api/clients/{id}/users", id))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].name").value("History Contact"));
    }

    @Test
    void detailWithoutOrdersIsEmptyAndUnknownClientReturns404() throws Exception {
        long id = createClient("No Orders", "no-orders@example.ca");
        performAsSales(get("/api/clients/{id}", id))
                .andExpect(status().isOk()).andExpect(jsonPath("$.orders").isEmpty());
        performAsSales(get("/api/clients/{id}", Long.MAX_VALUE))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("clientNotFound"));
        mockMvc.perform(get("/api/clients/{id}", id)).andExpect(status().isUnauthorized());
        for (String role : new String[]{"BUSINESS_CLIENT", "ADMINISTRATOR", "EMBROIDERY_EMPLOYEE"}) {
            mockMvc.perform(get("/api/clients/{id}", id).with(user("other").roles(role)))
                    .andExpect(status().isForbidden());
        }
    }

    @Test
    void createsListsSearchesAndUpdatesClient() throws Exception {
        when(geocodingClient.findCoordinates(any()))
                .thenReturn(Optional.of(new Coordinates(new BigDecimal("45.500000"), new BigDecimal("-73.500000"))));

        String response = performAsSales(post("/api/clients")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(request("Acme Construction", "contact@acme.ca", "100.00")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.priceLevel").value("STANDARD"))
                .andExpect(jsonPath("$.latitude").value(45.5))
                .andExpect(jsonPath("$.geocodingWarning").value(false))
                .andReturn().getResponse().getContentAsString();
        long id = objectMapper.readTree(response).get("id").asLong();

        performAsSales(get("/api/clients").param("search", "construction"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].companyName").value("Acme Construction"));
        performAsSales(get("/api/clients"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].companyName").value("Acme Construction"));
        performAsSales(get("/api/clients/{id}", id))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.approvedCredit").value(100.0));

        performAsSales(put("/api/clients/{id}", id)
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
        performAsSales(post("/api/clients").contentType(MediaType.APPLICATION_JSON)
                .content(request("First Company", "person@example.ca", null)))
                .andExpect(status().isCreated());

        performAsSales(post("/api/clients").contentType(MediaType.APPLICATION_JSON)
                        .content(request("Second Company", "PERSON@EXAMPLE.CA", null)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("duplicateEmail"))
                .andExpect(jsonPath("$.fieldErrors.email").value("duplicateEmail"));
    }

    @Test
    void rejectsMissingRequiredFieldsAndNegativeCredit() throws Exception {
        String missingCompany = request("", "person@example.ca", null);
        performAsSales(post("/api/clients").contentType(MediaType.APPLICATION_JSON).content(missingCompany))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.companyName").value("required"));

        performAsSales(post("/api/clients").contentType(MediaType.APPLICATION_JSON)
                        .content(request("Test Company", "person@example.ca", "-1.00")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.approvedCredit").value("creditNonNegative"));

        String invalidProvince = request("Test Company", "person@example.ca", null).replace("\"qc\"", "\"ZZ\"");
        performAsSales(post("/api/clients").contentType(MediaType.APPLICATION_JSON).content(invalidProvince))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.province").value("invalidProvince"));
    }

    @Test
    void savesClientWithoutCoordinatesWhenGeocodingHasNoResult() throws Exception {
        when(geocodingClient.findCoordinates(any())).thenReturn(Optional.empty());
        performAsSales(post("/api/clients").contentType(MediaType.APPLICATION_JSON)
                        .content(request("No Coordinates Ltd", "contact@nocord.ca", null)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.latitude").value(nullValue()))
                .andExpect(jsonPath("$.geocodingWarning").value(true));

        Integer coordinateCount = jdbc.queryForObject(
                "SELECT COUNT(*) FROM contact_information WHERE latitude IS NOT NULL OR longitude IS NOT NULL",
                Integer.class);
        assertThat(coordinateCount).isZero();
    }

    @Test
    void savesCoordinatesOnRetryWithoutChangingTheUnitAddress() throws Exception {
        when(geocodingClient.findCoordinates(any())).thenAnswer(invocation -> {
            assertThat(TransactionSynchronizationManager.isActualTransactionActive()).isFalse();
            return Optional.empty();
        });
        String street = "825 rue Saint-Laurent Ouest, local 71";
        String body = request("Retry Company", "retry@example.ca", null, street);
        String response = performAsSales(post("/api/clients").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.street").value(street))
                .andExpect(jsonPath("$.geocodingWarning").value(true))
                .andReturn().getResponse().getContentAsString();
        long id = objectMapper.readTree(response).get("id").asLong();
        when(geocodingClient.findCoordinates(any())).thenAnswer(invocation -> {
            assertThat(TransactionSynchronizationManager.isActualTransactionActive()).isFalse();
            return Optional.of(new Coordinates(new BigDecimal("45.5"), new BigDecimal("-73.5")));
        });

        performAsSales(put("/api/clients/{id}", id).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.street").value(street))
                .andExpect(jsonPath("$.latitude").value(45.5))
                .andExpect(jsonPath("$.longitude").value(-73.5))
                .andExpect(jsonPath("$.geocodingWarning").value(false));
        performAsSales(get("/api/clients/{id}", id))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.street").value(street))
                .andExpect(jsonPath("$.latitude").value(45.5))
                .andExpect(jsonPath("$.longitude").value(-73.5));
    }

    @Test
    void geocodesChangedAddressesAgainAndWarnsIfTheNewAddressCannotBeFound() throws Exception {
        when(geocodingClient.findCoordinates(any())).thenAnswer(invocation -> {
            assertThat(TransactionSynchronizationManager.isActualTransactionActive()).isFalse();
            return Optional.of(new Coordinates(new BigDecimal("45.500000"), new BigDecimal("-73.500000")));
        });
        String response = performAsSales(post("/api/clients").contentType(MediaType.APPLICATION_JSON)
                        .content(request("Moving Company", "moving@example.ca", null)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        long id = objectMapper.readTree(response).get("id").asLong();
        when(geocodingClient.findCoordinates(any())).thenAnswer(invocation -> {
            assertThat(TransactionSynchronizationManager.isActualTransactionActive()).isFalse();
            ContactInformation contact = invocation.getArgument(0);
            return contact.getStreet().equals("200 Main Street")
                    ? Optional.of(new Coordinates(new BigDecimal("45.600000"), new BigDecimal("-73.600000")))
                    : Optional.empty();
        });

        performAsSales(put("/api/clients/{id}", id).contentType(MediaType.APPLICATION_JSON)
                        .content(request("Moving Company", "moving@example.ca", null, "200 Main Street")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.latitude").value(45.6))
                .andExpect(jsonPath("$.geocodingWarning").value(false));
        performAsSales(put("/api/clients/{id}", id).contentType(MediaType.APPLICATION_JSON)
                        .content(request("Moving Company", "moving@example.ca", null, "300 Main Street")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.latitude").value(nullValue()))
                .andExpect(jsonPath("$.geocodingWarning").value(true));
    }

    @Test
    void reportsNotFound() throws Exception {
        performAsSales(get("/api/clients/9999")).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("clientNotFound"));
    }

    @Test
    @Transactional
    void listsOnlyTheRequestedCompanyPeopleAndReturnsAnEmptyListForAnUnlinkedCompany() throws Exception {
        long linked = createClient("Linked Company", "linked@example.ca");
        long unlinked = createClient("Unlinked Company", "unlinked@example.ca");
        users.save(new AppUser("Casey Roy", "casey@example.ca", Role.BUSINESS_CLIENT, true, linked));
        users.save(new AppUser("Pat Gone", "pat@example.ca", Role.BUSINESS_CLIENT, false, linked));
        users.save(new AppUser("Alex Lee", "alex@example.ca", Role.BUSINESS_CLIENT, true, linked));
        users.save(new AppUser("Sam Li", "sam@example.ca", Role.BUSINESS_CLIENT, true));

        performAsSales(get("/api/clients/{id}/users", linked))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].length()").value(2))
                .andExpect(jsonPath("$[0].name").value("Alex Lee"))
                .andExpect(jsonPath("$[0].email").value("alex@example.ca"))
                .andExpect(jsonPath("$[1].name").value("Casey Roy"));
        performAsSales(get("/api/clients/{id}/users", unlinked))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
        performAsSales(get("/api/clients/{id}/users", Long.MAX_VALUE))
                .andExpect(status().isNotFound());
    }

    @Test
    void requiresTheSalesRepresentativeRole() throws Exception {
        mockMvc.perform(get("/api/clients")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/clients").with(user("client").roles("BUSINESS_CLIENT")))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/clients/1/users")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/clients/1/users").with(user("client").roles("BUSINESS_CLIENT")))
                .andExpect(status().isForbidden());
    }

    @Test
    void pricingRoutesRequireTheSalesRepresentativeRole() throws Exception {
        for (String path : new String[]{"price-level", "negotiated-prices"}) {
            String body = path.equals("price-level") ? "{\"priceLevel\":\"NEGOTIATED\"}" : "{\"prices\":[]}";
            mockMvc.perform(pricingRequest(1, path, body)).andExpect(status().isUnauthorized());
            mockMvc.perform(pricingRequest(1, path, body).with(user("client").roles("BUSINESS_CLIENT")))
                    .andExpect(status().isForbidden());
        }
    }

    @Test
    void switchingToNegotiatedPersistsZeroCreditWhenNoCreditWasApproved() throws Exception {
        long id = createClient("No Credit Company", "no-credit@example.ca");
        performAsSales(get("/api/clients/{id}", id))
                .andExpect(jsonPath("$.approvedCredit").value(nullValue()));
        performAsSales(pricingRequest(id, "price-level", "{\"priceLevel\":\"NEGOTIATED\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.priceLevel").value("NEGOTIATED"))
                .andExpect(jsonPath("$.approvedCredit").value(0.0));
        performAsSales(get("/api/clients/{id}", id))
                .andExpect(jsonPath("$.approvedCredit").value(0.0));
        performAsSales(get("/api/clients"))
                .andExpect(jsonPath("$[0].approvedCredit").value(0.0));
        assertThat(jdbc.queryForObject("SELECT approved_credit FROM client WHERE id = ?", BigDecimal.class, id))
                .isEqualTo(new BigDecimal("0.00"));
    }

    @Test
    void createsNegotiatedClientsInOneRequestAndRetainsPricingOnContactUpdates() throws Exception {
        String body = request("Negotiated On Creation", "new-negotiated@example.ca", null)
                .replace("\"priceLevel\":null", "\"priceLevel\":\"NEGOTIATED\"");
        String response = performAsSales(post("/api/clients").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.priceLevel").value("NEGOTIATED"))
                .andExpect(jsonPath("$.approvedCredit").value(0.0))
                .andReturn().getResponse().getContentAsString();
        long id = objectMapper.readTree(response).get("id").asLong();
        performAsSales(put("/api/clients/{id}", id).contentType(MediaType.APPLICATION_JSON)
                        .content(request("Updated Company", "new-negotiated@example.ca", null)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.priceLevel").value("NEGOTIATED"))
                .andExpect(jsonPath("$.approvedCredit").value(0.0));
        performAsSales(get("/api/clients/{id}", id))
                .andExpect(jsonPath("$.priceLevel").value("NEGOTIATED"))
                .andExpect(jsonPath("$.approvedCredit").value(0.0));
    }

    @Test
    void persistsPricingLevelAndKeepsCreditWhenPricingDoesNotSupplyIt() throws Exception {
        long id = createClient("Pricing Company", "pricing@example.ca");
        performAsSales(pricingRequest(id, "price-level", "{\"priceLevel\":\"NEGOTIATED\",\"approvedCredit\":125.50}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.priceLevel").value("NEGOTIATED"));
        performAsSales(pricingRequest(id, "price-level", "{\"priceLevel\":\"STANDARD\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.approvedCredit").value(125.50));
        performAsSales(pricingRequest(id, "price-level", "{\"priceLevel\":\"NEGOTIATED\"}"))
                .andExpect(status().isOk());

        performAsSales(get("/api/clients/{id}", id))
                .andExpect(jsonPath("$.priceLevel").value("NEGOTIATED"))
                .andExpect(jsonPath("$.approvedCredit").value(125.50));
        performAsSales(get("/api/clients"))
                .andExpect(jsonPath("$[0].priceLevel").value("NEGOTIATED"))
                .andExpect(jsonPath("$[0].approvedCredit").value(125.50));
        performAsSales(put("/api/clients/{id}", id).contentType(MediaType.APPLICATION_JSON)
                        .content(request("Pricing Company Updated", "pricing@example.ca", null)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.priceLevel").value("NEGOTIATED"))
                .andExpect(jsonPath("$.approvedCredit").value(0.0));
    }

    @Test
    void replacesPricesAtomicallyAndPreservesThePreviousSetOnRejection() throws Exception {
        long id = createClient("Negotiated Company", "negotiated@example.ca");
        long first = createProduct("PRICE-A");
        long second = createProduct("PRICE-B");
        String initial = "{\"prices\":[{\"productId\":%d,\"amount\":25.50},{\"productId\":%d,\"amount\":10.00}]}"
                .formatted(first, second);
        performAsSales(pricingRequest(id, "negotiated-prices", initial))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("negotiatedPriceLevelRequired"));
        performAsSales(pricingRequest(id, "price-level", "{\"priceLevel\":\"NEGOTIATED\"}"))
                .andExpect(status().isOk());
        performAsSales(pricingRequest(id, "negotiated-prices", initial)).andExpect(status().isNoContent());
        performAsSales(get("/api/clients/{id}/negotiated-prices", id))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].productId").value(first))
                .andExpect(jsonPath("$[0].amount").value(25.50))
                .andExpect(jsonPath("$[1].productId").value(second));

        String negative = "{\"prices\":[{\"productId\":%d,\"amount\":0},{\"productId\":%d,\"amount\":-0.001}]}"
                .formatted(first, second);
        performAsSales(pricingRequest(id, "negotiated-prices", negative).locale(Locale.ENGLISH))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("validationFailed"))
                .andExpect(jsonPath("$.fieldErrors['prices[1].amount']").value("Price cannot be below 0."));
        performAsSales(pricingRequest(id, "negotiated-prices", negative).locale(Locale.CANADA_FRENCH))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors['prices[1].amount']").value("Le prix ne peut pas être inférieur à 0."));
        performAsSales(pricingRequest(id, "negotiated-prices", initial.replace(
                        "\"productId\":" + second, "\"productId\":" + Long.MAX_VALUE)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("productNotFound"));
        performAsSales(pricingRequest(id, "negotiated-prices", initial.replace(
                        "\"productId\":" + second, "\"productId\":" + first)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.prices").value("duplicateProduct"));
        assertThat(storedPrices(id)).containsExactly(new BigDecimal("25.50"), new BigDecimal("10.00"));

        String replacement = "{\"prices\":[{\"productId\":%d,\"amount\":0}]}".formatted(first);
        performAsSales(pricingRequest(id, "negotiated-prices", replacement)).andExpect(status().isNoContent());
        performAsSales(pricingRequest(id, "negotiated-prices", replacement)).andExpect(status().isNoContent());
        assertThat(storedPrices(id)).containsExactly(new BigDecimal("0.00"));
        performAsSales(get("/api/clients/{id}/negotiated-prices", id))
                .andExpect(status().isOk()).andExpect(jsonPath("$[0].amount").value(0));
        performAsSales(get("/api/clients/{id}/negotiated-prices", Long.MAX_VALUE))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/api/clients/{id}/negotiated-prices", id))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/clients/{id}/negotiated-prices", id).with(user("client").roles("BUSINESS_CLIENT")))
                .andExpect(status().isForbidden());
        performAsSales(pricingRequest(id, "negotiated-prices", "{\"prices\":[]}"))
                .andExpect(status().isNoContent());
        performAsSales(get("/api/clients/{id}/negotiated-prices", id))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(0));
        performAsSales(pricingRequest(Long.MAX_VALUE, "negotiated-prices", replacement))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("clientNotFound"));
    }

    private MockHttpServletRequestBuilder pricingRequest(long id, String path, String body) {
        return put("/api/clients/{id}/{path}", id, path).contentType(MediaType.APPLICATION_JSON).content(body);
    }

    private long createProduct(String styleNumber) throws Exception {
        String response = performAsSales(post("/api/products").contentType(MediaType.APPLICATION_JSON).content("""
                {
                  "name": "Work Shirt",
                  "styleNumber": "%s",
                  "category": "TOPS",
                  "basePrice": 30.00,
                  "imageDataUrl": "data:image/png;base64,AA==",
                  "embroideryPlace": "NONE",
                  "sizes": [{"name": "M", "extraPrice": 0}],
                  "colours": [],
                  "standardDiscount": 0
                }
                """.formatted(styleNumber)))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(response).get("id").asLong();
    }

    private List<BigDecimal> storedPrices(long id) {
        return jdbc.queryForList("SELECT amount FROM negotiated_price WHERE client_id = ? ORDER BY product_id",
                BigDecimal.class, id);
    }

    private long createClient(String companyName, String email) throws Exception {
        String response = performAsSales(post("/api/clients").contentType(MediaType.APPLICATION_JSON)
                        .content(request(companyName, email, null)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(response).get("id").asLong();
    }

    private org.springframework.test.web.servlet.ResultActions performAsSales(MockHttpServletRequestBuilder request)
            throws Exception {
        return mockMvc.perform(request.with(user("sales").roles("SALES_REPRESENTATIVE")));
    }

    private String request(String companyName, String email, String approvedCredit) throws Exception {
        return request(companyName, email, approvedCredit, "100 Main Street");
    }

    private String request(String companyName, String email, String approvedCredit, String street) throws Exception {
        return objectMapper.writeValueAsString(new ClientRequest(companyName, "Jordan Lee", email,
                "450-555-0123", street, "Longueuil", "qc", "J4K 2V1",
                "Workwear account", approvedCredit == null ? null : new BigDecimal(approvedCredit), null));
    }
}
