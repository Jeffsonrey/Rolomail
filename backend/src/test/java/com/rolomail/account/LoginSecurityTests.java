package com.rolomail.account;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.rolomail.TestcontainersConfiguration;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

/** ROL-12 acceptance criteria on the server side: the role comes from the database, other roles get 403. */
@SpringBootTest
@Import({TestcontainersConfiguration.class, TestTokens.class})
class LoginSecurityTests {

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private AppUserRepository users;

    @Autowired
    private TestTokens tokens;

    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        users.deleteAll();
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }

    // Criterion 1: a valid account gets the role stored in RoloMail.
    @ParameterizedTest
    @EnumSource(Role.class)
    void validAccountGetsItsRoleFromTheDatabase(Role role) throws Exception {
        var token = signInAs(role, true);

        call("/api/me", token)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.role").value(role.name()))
                .andExpect(jsonPath("$.name").value("Test " + role))
                .andExpect(jsonPath("$.email").value(emailOf(role)));
    }

    @ParameterizedTest
    @EnumSource(Role.class)
    void eachRoleReachesItsOwnEndpoint(Role role) throws Exception {
        call(endpointOf(role), signInAs(role, true)).andExpect(status().isOk());
    }

    // Criterion 3: an endpoint of another role answers 403 "not allowed".
    @ParameterizedTest
    @EnumSource(Role.class)
    void otherRolesGetForbidden(Role role) throws Exception {
        var token = signInAs(role, true);

        for (Role other : Role.values()) {
            if (other != role) {
                call(endpointOf(other), token)
                        .andExpect(status().isForbidden())
                        .andExpect(jsonPath("$.code").value("FORBIDDEN"));
            }
        }
    }

    // Criterion 2: a deactivated account passes Auth0 but gets no access at all.
    @Test
    void deactivatedAccountIsRefusedEverywhere() throws Exception {
        var token = signInAs(Role.BUSINESS_CLIENT, false);

        call("/api/me", token)
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("ACCOUNT_DEACTIVATED"));
        call(endpointOf(Role.BUSINESS_CLIENT), token)
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("ACCOUNT_DEACTIVATED"));
    }

    @Test
    void personWithoutRoloMailAccountIsRefused() throws Exception {
        call("/api/me", tokens.issue("auth0|stranger", "stranger@example.com"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("ACCOUNT_DEACTIVATED"));
    }

    // Criterion 4: not logged in means no data.
    @Test
    void notLoggedInGets401() throws Exception {
        mvc.perform(get("/api/me")).andExpect(status().isUnauthorized());
    }

    @Test
    void tokenNotSignedByAuth0Gets401() throws Exception {
        call("/api/me", "not-a-real-token").andExpect(status().isUnauthorized());
    }

    @Test
    void pathsOutsideTheApiAreClosed() throws Exception {
        call("/anything-else", signInAs(Role.ADMINISTRATOR, true)).andExpect(status().isForbidden());
    }

    @Test
    void healthCheckStaysOpenForDocker() throws Exception {
        mvc.perform(get("/actuator/health")).andExpect(status().isOk());
    }

    @Test
    void firstSignInLinksTheAccountByEmailThenUsesTheAuth0Id() throws Exception {
        users.save(new AppUser("Julie Tremblay", "client@rolomail.test", Role.BUSINESS_CLIENT, true));

        call("/api/me", tokens.issue("auth0|julie", "Client@RoloMail.test")).andExpect(status().isOk());
        assertThat(users.findByAuth0Id("auth0|julie")).isPresent();

        // Later tokens are matched by the Auth0 id, even without the email claim.
        call("/api/me", tokens.issue("auth0|julie", null))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Julie Tremblay"));
    }

    @Test
    void emailAlreadyLinkedToAnotherAuth0IdIsNotTakenOver() throws Exception {
        users.save(new AppUser("Julie Tremblay", "client@rolomail.test", Role.BUSINESS_CLIENT, true));
        call("/api/me", tokens.issue("auth0|julie", "client@rolomail.test")).andExpect(status().isOk());

        call("/api/me", tokens.issue("auth0|someone-else", "client@rolomail.test"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("ACCOUNT_DEACTIVATED"));
    }

    private String signInAs(Role role, boolean active) {
        users.save(new AppUser("Test " + role, emailOf(role), role, active));
        return tokens.issue("auth0|" + role.name().toLowerCase(), emailOf(role));
    }

    private static String emailOf(Role role) {
        return role.name().toLowerCase() + "@rolomail.test";
    }

    private static String endpointOf(Role role) {
        return "/api/test/" + role.name().toLowerCase().replace('_', '-');
    }

    private ResultActions call(String path, String token) throws Exception {
        return mvc.perform(get(path).header("Authorization", "Bearer " + token));
    }
}
