package com.rolomail.account;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.rolomail.TestcontainersConfiguration;
import com.rolomail.audit.AuditEntryRepository;
import com.rolomail.client.Client;
import com.rolomail.client.ClientRepository;
import com.rolomail.client.ContactInformation;
import java.util.Optional;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.client.RestClientException;
import org.springframework.web.context.WebApplicationContext;

/** ROL-15 acceptance criteria against the real security chain and PostgreSQL. Auth0 itself is replaced. */
@SpringBootTest
@Import({TestcontainersConfiguration.class, TestTokens.class})
class AccountApiTests {

    private static final String ADMIN_EMAIL = "admin@rolomail.test";

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private AppUserRepository users;

    @Autowired
    private AuditEntryRepository audit;

    @Autowired
    private ClientRepository clients;

    @Autowired
    private TestTokens tokens;

    @MockitoBean
    private Auth0Users auth0;

    private MockMvc mvc;
    private AppUser admin;

    @BeforeEach
    void setUp() {
        users.deleteAll();
        audit.deleteAll();
        admin = users.save(new AppUser("Sophie Martin", ADMIN_EMAIL, Role.ADMINISTRATOR, true));
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }

    /** Accounts point to companies, so remove them first: the client tests delete every company. */
    @AfterEach
    void cleanUp() {
        users.deleteAll();
        clients.deleteAll();
    }

    // Criterion 1: unique email and one role, then the person signs in with that role and nothing more.
    @Test
    void administratorCreatesAnAccountThatSignsInWithThatRoleOnly() throws Exception {
        create(ADMIN_EMAIL, account(" Marc Tremblay ", "Marc@Rolomail.test", "SALES_REPRESENTATIVE"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.email").value("Marc@Rolomail.test"))
                .andExpect(jsonPath("$.role").value("SALES_REPRESENTATIVE"))
                .andExpect(jsonPath("$.active").value(true));

        var token = tokens.issue("auth0|marc", "marc@rolomail.test");
        mvc.perform(get("/api/me").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.role").value("SALES_REPRESENTATIVE"));
        mvc.perform(post("/api/accounts").header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(account("Someone", "someone@rolomail.test", "ADMINISTRATOR")))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
    }

    @Test
    void savesTheAuth0IdWhenAuth0CreatesTheUser() throws Exception {
        when(auth0.create(anyString(), anyString())).thenReturn(Optional.of("auth0|created"));

        create(ADMIN_EMAIL, account("Alex Gagnon", "alex@rolomail.test", "EMBROIDERY_EMPLOYEE"))
                .andExpect(status().isCreated());

        assertThat(users.findByAuth0Id("auth0|created")).get()
                .extracting(AppUser::getEmail).isEqualTo("alex@rolomail.test");
    }

    // Criterion 3: an email already used by another account is refused, whatever the capitals.
    @Test
    void refusesAnEmailAlreadyUsedByAnotherAccount() throws Exception {
        create(ADMIN_EMAIL, account("Somebody", "ADMIN@rolomail.test", "SALES_REPRESENTATIVE"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("duplicate_email"));

        assertThat(users.findAll()).hasSize(1);
        assertThat(audit.findAll()).isEmpty();
    }

    // Criterion 4: the creation is in the audit log, with who did it.
    @Test
    void recordsTheCreationInTheAuditLog() throws Exception {
        var company = company("Acme Construction", "info@acme.test");
        create(ADMIN_EMAIL, clientAccount("Julie Tremblay", "julie@rolomail.test", company.getId()))
                .andExpect(status().isCreated());

        var created = users.findByEmailIgnoreCase("julie@rolomail.test").orElseThrow();
        var entries = audit.findByTargetTypeAndTargetIdOrderByOccurredAtAsc("ACCOUNT", created.getId());
        assertThat(entries).singleElement().satisfies(entry -> {
            assertThat(entry.getAction()).isEqualTo("ACCOUNT_CREATED");
            assertThat(entry.getActorId()).isEqualTo(admin.getId());
            assertThat(entry.getActorEmail()).isEqualTo(ADMIN_EMAIL);
            assertThat(entry.getDetails()).isEqualTo("""
                    [{"field":"role","from":null,"to":"BUSINESS_CLIENT"},{"field":"clientId","from":null,"to":"%d"}]"""
                    .formatted(company.getId()));
            assertThat(entry.getOccurredAt()).isNotNull();
        });
    }

    // Criterion 2: a Business Client is linked to a company, and several accounts can share it.
    @Test
    void linksSeveralBusinessClientAccountsToTheSameCompany() throws Exception {
        var company = company("Acme Construction", "info@acme.test");

        create(ADMIN_EMAIL, clientAccount("Julie Tremblay", "julie@acme.test", company.getId()))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.clientId").value(company.getId()));
        create(ADMIN_EMAIL, clientAccount("Paul Bouchard", "paul@acme.test", company.getId()))
                .andExpect(status().isCreated());

        assertThat(users.findAll()).filteredOn(user -> company.getId().equals(user.getClientId()))
                .extracting(AppUser::getEmail).containsExactlyInAnyOrder("julie@acme.test", "paul@acme.test");
    }

    @Test
    void refusesABusinessClientWithoutAnExistingCompany() throws Exception {
        create(ADMIN_EMAIL, account("Julie Tremblay", "julie@acme.test", "BUSINESS_CLIENT"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.clientId").value("Choose a company."));
        create(ADMIN_EMAIL, clientAccount("Julie Tremblay", "julie@acme.test", 999_999L))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.clientId").value("Choose a company."));

        assertThat(users.findByEmailIgnoreCase("julie@acme.test")).isEmpty();
    }

    @Test
    void otherRolesNeverGetACompany() throws Exception {
        var company = company("Acme Construction", "info@acme.test");

        create(ADMIN_EMAIL, clientAccount("Marc Tremblay", "marc@rolomail.test", company.getId())
                        .replace("BUSINESS_CLIENT", "SALES_REPRESENTATIVE"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.clientId").doesNotExist());
    }

    @Test
    void listsCompaniesByNameForTheAdministratorOnly() throws Exception {
        company("Zeta Plumbing", "info@zeta.test");
        var acme = company("Acme Construction", "info@acme.test");

        mvc.perform(get("/api/accounts/companies").header("Authorization", "Bearer " + tokenOf(ADMIN_EMAIL)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(acme.getId()))
                .andExpect(jsonPath("$[0].name").value("Acme Construction"))
                .andExpect(jsonPath("$[1].name").value("Zeta Plumbing"));

        users.save(new AppUser("Marc Tremblay", "sales@rolomail.test", Role.SALES_REPRESENTATIVE, true));
        mvc.perform(get("/api/accounts/companies").header("Authorization", "Bearer " + tokenOf("sales@rolomail.test")))
                .andExpect(status().isForbidden());
    }

    @Test
    void savesNothingWhenAuth0Fails() throws Exception {
        when(auth0.create(anyString(), anyString()))
                .thenThrow(new Auth0UnavailableException(new RestClientException("down")));

        create(ADMIN_EMAIL, account("Marc Tremblay", "marc@rolomail.test", "SALES_REPRESENTATIVE"))
                .andExpect(status().isBadGateway())
                .andExpect(jsonPath("$.code").value("auth0_unavailable"));

        assertThat(users.findByEmailIgnoreCase("marc@rolomail.test")).isEmpty();
        assertThat(audit.findAll()).isEmpty();
    }

    @Test
    void explainsMissingOrInvalidFields() throws Exception {
        create(ADMIN_EMAIL, "{\"name\":\" \",\"email\":\"not-an-email\"}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("invalid_request"))
                .andExpect(jsonPath("$.fieldErrors.name").value("Name is required."))
                .andExpect(jsonPath("$.fieldErrors.email").value("Enter a valid email."))
                .andExpect(jsonPath("$.fieldErrors.role").value("Choose a role."));
    }

    @ParameterizedTest
    @EnumSource(value = Role.class, names = "ADMINISTRATOR", mode = EnumSource.Mode.EXCLUDE)
    void otherRolesCannotCreateAccounts(Role role) throws Exception {
        var email = role.name().toLowerCase() + "@rolomail.test";
        users.save(new AppUser("Test " + role, email, role, true));

        create(email, account("Someone", "someone@rolomail.test", "ADMINISTRATOR"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));

        assertThat(users.findByEmailIgnoreCase("someone@rolomail.test")).isEmpty();
    }

    @Test
    void requestWithoutTokenGets401() throws Exception {
        mvc.perform(post("/api/accounts").contentType(MediaType.APPLICATION_JSON)
                        .content(account("Someone", "someone@rolomail.test", "ADMINISTRATOR")))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void savesAndReturnsTheSignedInPersonsPreferredLanguage() throws Exception {
        var token = tokenOf(ADMIN_EMAIL);

        mvc.perform(get("/api/me").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.preferredLanguage").doesNotExist());

        mvc.perform(put("/api/me/language").header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"language\":\"FR\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.preferredLanguage").value("FR"));

        mvc.perform(get("/api/me").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.preferredLanguage").value("FR"));
    }

    @Test
    void refusesAPreferredLanguageOutsideENAndFR() throws Exception {
        mvc.perform(put("/api/me/language").header("Authorization", "Bearer " + tokenOf(ADMIN_EMAIL))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"language\":\"DE\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("invalid_request"))
                .andExpect(jsonPath("$.fieldErrors.language").value("Choose EN or FR."));
    }

    @Test
    void refusesAMissingPreferredLanguage() throws Exception {
        mvc.perform(put("/api/me/language").header("Authorization", "Bearer " + tokenOf(ADMIN_EMAIL))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("invalid_request"))
                .andExpect(jsonPath("$.fieldErrors.language").value("Choose EN or FR."));
    }

    private ResultActions create(String signedInEmail, String body) throws Exception {
        return mvc.perform(post("/api/accounts")
                .header("Authorization", "Bearer " + tokenOf(signedInEmail))
                .contentType(MediaType.APPLICATION_JSON)
                .content(body));
    }

    private String tokenOf(String email) {
        return tokens.issue("auth0|" + email, email);
    }

    private Client company(String name, String email) {
        return clients.save(new Client(name, "Contact", null, null,
                new ContactInformation(email, "450-555-0100", "1 rue Principale", "Longueuil", "QC", "J4K 1A1",
                        null, null)));
    }

    private static String clientAccount(String name, String email, Long clientId) {
        return """
                {"name": "%s", "email": "%s", "role": "BUSINESS_CLIENT", "clientId": %d}
                """.formatted(name, email, clientId);
    }

    private static String account(String name, String email, String role) {
        return """
                {"name": "%s", "email": "%s", "role": "%s"}
                """.formatted(name, email, role);
    }
}
