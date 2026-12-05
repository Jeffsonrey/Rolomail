package com.rolomail.account;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.ExpectedCount.never;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.jsonPath;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

/** The calls made to Auth0, checked against a fake server: nothing leaves the machine. */
class Auth0ManagementUsersTests {

    private static final String AUTH0 = "https://rolomail-test.auth0.com";

    private MockRestServiceServer server;
    private Auth0ManagementUsers auth0;

    @BeforeEach
    void setUp() {
        var builder = RestClient.builder();
        server = MockRestServiceServer.bindTo(builder).build();
        auth0 = new Auth0ManagementUsers(builder, "rolomail-test.auth0.com", "m2m-id", "m2m-secret", "Username-Password-Authentication");
    }

    @Test
    void createsTheUserAndSendsThePasswordEmail() {
        expectToken();
        server.expect(requestTo(AUTH0 + "/api/v2/users")).andExpect(method(HttpMethod.POST))
                .andExpect(header("Authorization", "Bearer mgmt-token"))
                .andExpect(jsonPath("$.email").value("marc@rolomail.test"))
                .andExpect(jsonPath("$.connection").value("Username-Password-Authentication"))
                .andRespond(withSuccess("{\"user_id\":\"auth0|new\"}", MediaType.APPLICATION_JSON));
        server.expect(requestTo(AUTH0 + "/dbconnections/change_password"))
                .andExpect(jsonPath("$.email").value("marc@rolomail.test"))
                .andRespond(withSuccess());

        assertThat(auth0.create("Marc Tremblay", "marc@rolomail.test")).contains("auth0|new");
        server.verify();
    }

    @Test
    void keepsAnExistingAuth0UserWithoutEmailingIt() {
        expectToken();
        server.expect(requestTo(AUTH0 + "/api/v2/users")).andRespond(withStatus(HttpStatus.CONFLICT));
        server.expect(never(), requestTo(AUTH0 + "/dbconnections/change_password"));

        assertThat(auth0.create("Marc Tremblay", "marc@rolomail.test")).isEqualTo(Optional.empty());
        server.verify();
    }

    @Test
    void reportsAuth0Errors() {
        expectToken();
        server.expect(requestTo(AUTH0 + "/api/v2/users")).andRespond(withServerError());

        assertThatThrownBy(() -> auth0.create("Marc Tremblay", "marc@rolomail.test"))
                .isInstanceOf(Auth0UnavailableException.class);
    }

    @Test
    void reportsAMissingAccessToken() {
        server.expect(requestTo(AUTH0 + "/oauth/token")).andRespond(withSuccess("{}", MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> auth0.create("Marc Tremblay", "marc@rolomail.test"))
                .isInstanceOf(Auth0UnavailableException.class);
    }

    @Test
    void usesTheManagementApiOnlyWhenItsCredentialsAreSet() {
        var config = new Auth0UsersConfig();

        assertThat(config.auth0Users("", "", "", "Username-Password-Authentication")
                .create("Marc Tremblay", "marc@rolomail.test")).isEmpty();
        assertThat(config.auth0Users("rolomail-test.auth0.com", "m2m-id", "m2m-secret", "Username-Password-Authentication"))
                .isInstanceOf(Auth0ManagementUsers.class);
    }

    private void expectToken() {
        server.expect(requestTo(AUTH0 + "/oauth/token")).andExpect(method(HttpMethod.POST))
                .andExpect(jsonPath("$.grant_type").value("client_credentials"))
                .andExpect(jsonPath("$.audience").value(AUTH0 + "/api/v2/"))
                .andRespond(withSuccess("{\"access_token\":\"mgmt-token\"}", MediaType.APPLICATION_JSON));
    }
}
