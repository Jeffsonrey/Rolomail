package com.rolomail.client;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.rolomail.TestcontainersConfiguration;
import com.rolomail.account.AppUser;
import com.rolomail.account.AppUserRepository;
import com.rolomail.account.Role;
import com.rolomail.account.TestTokens;
import java.math.BigDecimal;
import java.util.Optional;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/** ROL-66 / UC-05 with real authentication, authorization, validation and PostgreSQL persistence. */
@SpringBootTest
@AutoConfigureMockMvc
@Import({TestcontainersConfiguration.class, TestTokens.class})
class CompanyContactApiTests {
    @Autowired private MockMvc mvc;
    @Autowired private AppUserRepository users;
    @Autowired private ClientRepository clients;
    @Autowired private TestTokens tokens;
    @MockitoBean private GeocodingClient geocoding;
    private Client own;
    private Client other;

    @BeforeEach
    void setUp() {
        cleanUp();
        own = company("Own Company", "own@example.ca");
        other = company("Other Company", "other@example.ca");
        users.save(new AppUser("Client", "client@example.ca", Role.BUSINESS_CLIENT, true, own.getId()));
        users.save(new AppUser("Colleague", "colleague@example.ca", Role.BUSINESS_CLIENT, true, own.getId()));
        users.save(new AppUser("Unlinked", "unlinked@example.ca", Role.BUSINESS_CLIENT, true));
        when(geocoding.findCoordinates(any())).thenReturn(Optional.empty());
    }

    @AfterEach
    void cleanUp() {
        users.deleteAll();
        clients.deleteAll();
    }

    @Test
    void updatesOnlyOwnContactAndRefreshesCoordinatesOutsideTheTransaction() throws Exception {
        when(geocoding.findCoordinates(any())).thenAnswer(invocation -> {
            assertThat(TransactionSynchronizationManager.isActualTransactionActive()).isFalse();
            ContactInformation address = invocation.getArgument(0);
            assertThat(address.getStreet()).isEqualTo("300 Main Street, Unit 4");
            return Optional.of(new Coordinates(new BigDecimal("46.123456"), new BigDecimal("-72.654321")));
        });
        // Extra fields cannot select another company or change its commercial terms.
        String body = contact().replace("\"contactName\":", "\"clientId\":" + other.getId()
                + ",\"companyName\":\"Hijacked\",\"approvedCredit\":999999,\"priceLevel\":\"STANDARD\",\"contactName\":");
        as("client@example.ca", put("/api/clients/me/contact").content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(own.getId()))
                .andExpect(jsonPath("$.companyName").value("Own Company"))
                .andExpect(jsonPath("$.contactName").value("New Contact"))
                .andExpect(jsonPath("$.email").value("new@example.ca"))
                .andExpect(jsonPath("$.phoneNumber").value("450-555-0200"))
                .andExpect(jsonPath("$.postalCode").value("J4K 2V1"))
                .andExpect(jsonPath("$.latitude").value(46.123456))
                .andExpect(jsonPath("$.longitude").value(-72.654321))
                .andExpect(jsonPath("$.priceLevel").value("NEGOTIATED"))
                .andExpect(jsonPath("$.approvedCredit").value(500))
                .andExpect(jsonPath("$.description").value("Sales notes"))
                .andExpect(jsonPath("$.geocodingWarning").value(false));
        as("colleague@example.ca", get("/api/clients/me/contact"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.street").value("300 Main Street, Unit 4"));
        assertThat(clients.findById(other.getId()).orElseThrow().getContactName()).isEqualTo("Original Contact");
        verify(geocoding).findCoordinates(any());
    }

    @Test
    void failedLookupClearsStaleCoordinatesAndSavingTheSameAddressRetries() throws Exception {
        as("client@example.ca", put("/api/clients/me/contact").content(contact()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.geocodingWarning").value(true))
                .andExpect(jsonPath("$.latitude").isEmpty()).andExpect(jsonPath("$.longitude").isEmpty());
        reset(geocoding);
        when(geocoding.findCoordinates(any())).thenReturn(Optional.of(
                new Coordinates(new BigDecimal("45.500000"), new BigDecimal("-73.500000"))));
        as("client@example.ca", put("/api/clients/me/contact").content(contact()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.geocodingWarning").value(false));
        verify(geocoding).findCoordinates(any());
    }

    @Test
    void cannotReadListOrModifyOtherCompaniesOrTheirPeopleOrPrices() throws Exception {
        for (String path : new String[]{"/api/clients", "/api/clients/" + other.getId(),
                "/api/clients/" + other.getId() + "/users", "/api/clients/" + other.getId() + "/negotiated-prices"}) {
            as("client@example.ca", get(path)).andExpect(status().isForbidden());
        }
        as("client@example.ca", put("/api/clients/" + other.getId())
                .content(contact().replace("\"contactName\":", "\"companyName\":\"Other Company\",\"contactName\":")))
                .andExpect(status().isForbidden());
        as("client@example.ca", get("/api/clients/me/contact").param("clientId", other.getId().toString()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.id").value(own.getId()));
    }

    @Test
    void rejectsInvalidDetailsAndDuplicateEmailsWithoutChangingSavedContact() throws Exception {
        as("client@example.ca", put("/api/clients/me/contact")
                .content(contact().replace("NEW@example.ca", "OTHER@EXAMPLE.CA")))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("duplicateEmail"));
        as("client@example.ca", put("/api/clients/me/contact")
                .content(contact().replace("j4k2v1", "invalid").replace("New Contact", " ")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.postalCode").value("invalidPostalCode"))
                .andExpect(jsonPath("$.fieldErrors.contactName").value("required"));
        as("client@example.ca", get("/api/clients/me/contact"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.contactName").value("Original Contact"));
    }

    @Test
    void unlinkedClientGetsAnActionableErrorOnReadAndWrite() throws Exception {
        as("unlinked@example.ca", get("/api/clients/me/contact"))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("company_required"));
        as("unlinked@example.ca", put("/api/clients/me/contact").content(contact()))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("company_required"));
    }

    @ParameterizedTest
    @EnumSource(value = Role.class, names = {"SALES_REPRESENTATIVE", "EMBROIDERY_EMPLOYEE", "ADMINISTRATOR"})
    void otherRolesCannotUseSelfService(Role role) throws Exception {
        users.save(new AppUser("Staff", "staff@example.ca", role, true));
        as("staff@example.ca", get("/api/clients/me/contact")).andExpect(status().isForbidden());
        as("staff@example.ca", put("/api/clients/me/contact").content(contact())).andExpect(status().isForbidden());
    }

    @Test
    void anonymousAndDeactivatedAccountsCannotReadOrWrite() throws Exception {
        mvc.perform(get("/api/clients/me/contact")).andExpect(status().isUnauthorized());
        mvc.perform(put("/api/clients/me/contact").contentType(MediaType.APPLICATION_JSON).content(contact()))
                .andExpect(status().isUnauthorized());
        users.save(new AppUser("Inactive", "inactive@example.ca", Role.BUSINESS_CLIENT, false, own.getId()));
        as("inactive@example.ca", get("/api/clients/me/contact")).andExpect(status().isForbidden());
        as("inactive@example.ca", put("/api/clients/me/contact").content(contact())).andExpect(status().isForbidden());
    }

    private Client company(String name, String email) {
        Client company = new Client(name, "Original Contact", "Sales notes", new BigDecimal("500.00"),
                new ContactInformation(email, "450-555-0100", "100 Main Street", "Longueuil", "QC", "J4K 2V1",
                        new BigDecimal("45.500000"), new BigDecimal("-73.500000")));
        company.updatePricing(PriceLevel.NEGOTIATED, null);
        return clients.saveAndFlush(company);
    }

    private ResultActions as(String email, MockHttpServletRequestBuilder request) throws Exception {
        return mvc.perform(request.contentType(MediaType.APPLICATION_JSON)
                .header("Authorization", "Bearer " + tokens.issue("auth0|" + email, email)));
    }

    private String contact() {
        return """
                {"contactName":" New Contact ","email":"NEW@example.ca","phoneNumber":"450-555-0200",
                 "street":"300 Main Street, Unit 4","city":"Longueuil","province":"qc","postalCode":"j4k2v1"}
                """;
    }
}
