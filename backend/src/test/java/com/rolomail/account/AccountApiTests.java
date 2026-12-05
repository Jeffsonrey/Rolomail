package com.rolomail.account;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.rolomail.TestcontainersConfiguration;
import com.rolomail.audit.AuditEntryRepository;
import java.util.Optional;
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
        create(ADMIN_EMAIL, account("Somebody", "ADMIN@rolomail.test", "BUSINESS_CLIENT"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("duplicate_email"));

        assertThat(users.findAll()).hasSize(1);
        assertThat(audit.findAll()).isEmpty();
    }

    // Criterion 4: the creation is in the audit log, with who did it.
    @Test
    void recordsTheCreationInTheAuditLog() throws Exception {
        create(ADMIN_EMAIL, account("Julie Tremblay", "julie@rolomail.test", "BUSINESS_CLIENT"))
                .andExpect(status().isCreated());

        var created = users.findByEmailIgnoreCase("julie@rolomail.test").orElseThrow();
        var entries = audit.findByTargetTypeAndTargetIdOrderByOccurredAtAsc("ACCOUNT", created.getId());
        assertThat(entries).singleElement().satisfies(entry -> {
            assertThat(entry.getAction()).isEqualTo("ACCOUNT_CREATED");
            assertThat(entry.getActorId()).isEqualTo(admin.getId());
            assertThat(entry.getActorEmail()).isEqualTo(ADMIN_EMAIL);
            assertThat(entry.getDetails()).isEqualTo("role=BUSINESS_CLIENT");
            assertThat(entry.getOccurredAt()).isNotNull();
        });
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

    private ResultActions create(String signedInEmail, String body) throws Exception {
        var token = tokens.issue("auth0|" + signedInEmail, signedInEmail);
        return mvc.perform(post("/api/accounts")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(body));
    }

    private static String account(String name, String email, String role) {
        return """
                {"name": "%s", "email": "%s", "role": "%s"}
                """.formatted(name, email, role);
    }
}
