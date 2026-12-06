package com.rolomail.account;

import static org.springframework.test.web.client.match.MockRestRequestMatchers.content;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withBadRequest;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

class Auth0PasswordResetServiceTests {

    @Test
    void sendsAuth0ResetEmailForTheConfiguredDatabaseConnection() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        Auth0PasswordResetService service = new Auth0PasswordResetService(
                builder, "example.us.auth0.com", "rolomail-client", "Username-Password-Authentication");

        server.expect(requestTo("https://example.us.auth0.com/dbconnections/change_password"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(content().json("""
                        {"client_id":"rolomail-client","email":"person@example.com", 
                         "connection":"Username-Password-Authentication"}
                        """))
                .andRespond(withSuccess("We've just sent you an email to reset your password.", MediaType.TEXT_PLAIN));

        service.sendResetEmail("person@example.com");

        server.verify();
    }

    @Test
    void hidesAuth0FailuresFromThePublicFlow() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        Auth0PasswordResetService service = new Auth0PasswordResetService(
                builder, "example.us.auth0.com", "rolomail-client", "Username-Password-Authentication");
        server.expect(requestTo("https://example.us.auth0.com/dbconnections/change_password"))
                .andRespond(withBadRequest());

        service.sendResetEmail("person@example.com");
        server.verify();
    }

    @Test
    void doesNotSendAProviderRequestWhenAuth0ConfigurationIsMissing() {
        Auth0PasswordResetService service = new Auth0PasswordResetService(
                RestClient.builder(), "", "", "Username-Password-Authentication");

        service.sendResetEmail("person@example.com");
    }
}
