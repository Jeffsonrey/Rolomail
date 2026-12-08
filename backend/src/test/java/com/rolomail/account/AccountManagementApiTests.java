package com.rolomail.account;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.rolomail.TestcontainersConfiguration;
import com.rolomail.audit.AuditEntry;
import com.rolomail.audit.AuditEntryRepository;
import com.rolomail.client.Client;
import com.rolomail.client.ClientRepository;
import com.rolomail.client.ContactInformation;
import java.util.List;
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
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

/** ROL-16 acceptance criteria against the real security chain and PostgreSQL. */
@SpringBootTest
@Import({TestcontainersConfiguration.class, TestTokens.class})
class AccountManagementApiTests {

    private static final String ADMIN_EMAIL = "admin@rolomail.test";
    private static final String SALES_EMAIL = "sales@rolomail.test";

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
    private AppUser sales;

    @BeforeEach
    void setUp() {
        users.deleteAll();
        audit.deleteAll();
        admin = users.save(new AppUser("Sophie Martin", ADMIN_EMAIL, Role.ADMINISTRATOR, true));
        sales = users.save(new AppUser("Marc Tremblay", SALES_EMAIL, Role.SALES_REPRESENTATIVE, true));
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }

    /** Accounts point to companies, so remove them first: the client tests delete every company. */
    @AfterEach
    void cleanUp() {
        users.deleteAll();
        clients.deleteAll();
    }

    // Criterion 1: a deactivated person can no longer sign in, and the history stays visible.
    @Test
    void deactivatedAccountIsRefusedAtOnceAndKeepsItsHistory() throws Exception {
        mvc.perform(asUser(SALES_EMAIL, get("/api/me"))).andExpect(status().isOk());

        setActive(sales.getId(), false)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(false))
                .andExpect(jsonPath("$.history[0].action").value("ACCOUNT_DEACTIVATED"))
                .andExpect(jsonPath("$.history[0].actorEmail").value(ADMIN_EMAIL));

        mvc.perform(asUser(SALES_EMAIL, get("/api/me")))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("ACCOUNT_DEACTIVATED"));
        mvc.perform(asAdmin(get("/api/accounts")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.email == '%s')].active".formatted(SALES_EMAIL)).value(false));
        mvc.perform(asAdmin(get("/api/accounts/{id}", sales.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value(SALES_EMAIL))
                .andExpect(jsonPath("$.history[0].action").value("ACCOUNT_DEACTIVATED"));
    }

    @Test
    void reactivatedAccountCanSignInAgain() throws Exception {
        setActive(sales.getId(), false).andExpect(status().isOk());

        setActive(sales.getId(), true)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(true));

        mvc.perform(asUser(SALES_EMAIL, get("/api/me"))).andExpect(status().isOk());
        assertThat(historyOf(sales)).extracting(AuditEntry::getAction)
                .containsExactly("ACCOUNT_DEACTIVATED", "ACCOUNT_REACTIVATED");
    }

    @Test
    void deactivatingTwiceRecordsItOnce() throws Exception {
        setActive(sales.getId(), false).andExpect(status().isOk());
        setActive(sales.getId(), false).andExpect(status().isOk());

        assertThat(historyOf(sales)).hasSize(1);
    }

    // Criterion 2: a new name or role is shown at once and recorded in the audit log.
    @Test
    void updatesTheNameAndRoleAndRecordsTheChange() throws Exception {
        update(sales.getId(), account(" Marc Tremblay-Roy ", "EMBROIDERY_EMPLOYEE"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Marc Tremblay-Roy"))
                .andExpect(jsonPath("$.role").value("EMBROIDERY_EMPLOYEE"))
                .andExpect(jsonPath("$.history[0].action").value("ACCOUNT_UPDATED"));

        mvc.perform(asUser(SALES_EMAIL, get("/api/me")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.role").value("EMBROIDERY_EMPLOYEE"));
        assertThat(historyOf(sales)).singleElement().satisfies(entry -> {
            assertThat(entry.getActorId()).isEqualTo(admin.getId());
            assertThat(entry.getActorEmail()).isEqualTo(ADMIN_EMAIL);
            assertThat(entry.getDetails()).isEqualTo(
                    "name: Marc Tremblay -> Marc Tremblay-Roy, role: SALES_REPRESENTATIVE -> EMBROIDERY_EMPLOYEE");
        });
    }

    @Test
    void savingWithoutChangesRecordsNothing() throws Exception {
        update(sales.getId(), account("Marc Tremblay", "SALES_REPRESENTATIVE"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.history").isEmpty());

        assertThat(historyOf(sales)).isEmpty();
    }

    @Test
    void aBusinessClientNeedsACompanyAndOtherRolesLoseIt() throws Exception {
        var company = company("Acme Construction", "info@acme.test");

        update(sales.getId(), account("Marc Tremblay", "BUSINESS_CLIENT"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.clientId").value("Choose a company."));
        update(sales.getId(), clientAccount("Marc Tremblay", company.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.clientId").value(company.getId()))
                .andExpect(jsonPath("$.companyName").value("Acme Construction"));

        update(sales.getId(), clientAccount("Marc Tremblay", company.getId()).replace("BUSINESS_CLIENT", "SALES_REPRESENTATIVE"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.clientId").doesNotExist())
                .andExpect(jsonPath("$.companyName").doesNotExist());
        assertThat(users.findById(sales.getId())).get().extracting(AppUser::getClientId).isNull();
        assertThat(historyOf(sales)).extracting(AuditEntry::getDetails).containsExactly(
                "role: SALES_REPRESENTATIVE -> BUSINESS_CLIENT, clientId: null -> " + company.getId(),
                "role: BUSINESS_CLIENT -> SALES_REPRESENTATIVE, clientId: " + company.getId() + " -> null");
    }

    @Test
    void anAdministratorCannotDeactivateThemselvesOrChangeTheirOwnRole() throws Exception {
        setActive(admin.getId(), false)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("own_account"));
        update(admin.getId(), account("Sophie Martin", "SALES_REPRESENTATIVE"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("own_account"));

        update(admin.getId(), account("Sophie Martin-Roy", "ADMINISTRATOR"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Sophie Martin-Roy"));
        assertThat(users.findById(admin.getId())).get().satisfies(user -> {
            assertThat(user.isActive()).isTrue();
            assertThat(user.getRole()).isEqualTo(Role.ADMINISTRATOR);
        });
    }

    @Test
    void listsEveryAccountByName() throws Exception {
        users.save(new AppUser("Alex Gagnon", "embroidery@rolomail.test", Role.EMBROIDERY_EMPLOYEE, false));

        mvc.perform(asAdmin(get("/api/accounts")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(3))
                .andExpect(jsonPath("$[0].name").value("Alex Gagnon"))
                .andExpect(jsonPath("$[0].active").value(false))
                .andExpect(jsonPath("$[1].name").value("Marc Tremblay"))
                .andExpect(jsonPath("$[2].name").value("Sophie Martin"));
    }

    @Test
    void explainsAnUnknownAccountAndInvalidFields() throws Exception {
        mvc.perform(asAdmin(get("/api/accounts/{id}", 999_999L)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("account_not_found"));
        setActive(999_999L, false).andExpect(status().isNotFound());
        update(sales.getId(), "{\"name\":\" \"}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.name").value("Name is required."))
                .andExpect(jsonPath("$.fieldErrors.role").value("Choose a role."));
    }

    @ParameterizedTest
    @EnumSource(value = Role.class, names = "ADMINISTRATOR", mode = EnumSource.Mode.EXCLUDE)
    void otherRolesCannotManageAccounts(Role role) throws Exception {
        var email = role.name().toLowerCase() + "@other.test";
        users.save(new AppUser("Test " + role, email, role, true));

        for (var request : List.of(
                get("/api/accounts"),
                get("/api/accounts/{id}", sales.getId()),
                put("/api/accounts/{id}", sales.getId()).contentType(MediaType.APPLICATION_JSON)
                        .content(account("Someone", "ADMINISTRATOR")),
                patch("/api/accounts/{id}/status", sales.getId()).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"active\":false}"))) {
            mvc.perform(asUser(email, request))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        }
        assertThat(users.findById(sales.getId())).get().satisfies(user -> {
            assertThat(user.isActive()).isTrue();
            assertThat(user.getRole()).isEqualTo(Role.SALES_REPRESENTATIVE);
        });
    }

    private ResultActions update(Long id, String body) throws Exception {
        return mvc.perform(asAdmin(put("/api/accounts/{id}", id).contentType(MediaType.APPLICATION_JSON).content(body)));
    }

    private ResultActions setActive(Long id, boolean active) throws Exception {
        return mvc.perform(asAdmin(patch("/api/accounts/{id}/status", id)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"active\":" + active + "}")));
    }

    private MockHttpServletRequestBuilder asAdmin(MockHttpServletRequestBuilder request) {
        return asUser(ADMIN_EMAIL, request);
    }

    private MockHttpServletRequestBuilder asUser(String email, MockHttpServletRequestBuilder request) {
        return request.header("Authorization", "Bearer " + tokens.issue("auth0|" + email, email));
    }

    private List<AuditEntry> historyOf(AppUser user) {
        return audit.findByTargetTypeAndTargetIdOrderByOccurredAtAsc("ACCOUNT", user.getId());
    }

    private Client company(String name, String email) {
        return clients.save(new Client(name, "Contact", null, null,
                new ContactInformation(email, "450-555-0100", "1 rue Principale", "Longueuil", "QC", "J4K 1A1",
                        null, null)));
    }

    private static String clientAccount(String name, Long clientId) {
        return """
                {"name": "%s", "role": "BUSINESS_CLIENT", "clientId": %d}
                """.formatted(name, clientId);
    }

    private static String account(String name, String role) {
        return """
                {"name": "%s", "role": "%s"}
                """.formatted(name, role);
    }
}
