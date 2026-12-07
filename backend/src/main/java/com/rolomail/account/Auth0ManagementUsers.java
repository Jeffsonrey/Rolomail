package com.rolomail.account;

import java.security.SecureRandom;
import java.util.Base64;
import java.util.Map;
import java.util.Optional;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

/**
 * Creates the user with the Auth0 Management API, then asks Auth0 to email the person a link to choose
 * their password. Needs a Machine-to-Machine application with the {@code create:users} scope and the
 * database connection enabled (see .env.example).
 */
class Auth0ManagementUsers implements Auth0Users {

    private static final SecureRandom RANDOM = new SecureRandom();

    private final RestClient auth0;
    private final String audience;
    private final String clientId;
    private final String clientSecret;
    private final String connection;

    Auth0ManagementUsers(RestClient.Builder builder, String domain, String clientId, String clientSecret,
            String connection) {
        this.auth0 = builder.baseUrl("https://" + domain).build();
        this.audience = "https://" + domain + "/api/v2/";
        this.clientId = clientId;
        this.clientSecret = clientSecret;
        this.connection = connection;
    }

    @Override
    public Optional<String> create(String name, String email) {
        try {
            var token = auth0.post().uri("/oauth/token")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("grant_type", "client_credentials", "client_id", clientId,
                            "client_secret", clientSecret, "audience", audience))
                    .retrieve().body(TokenResponse.class);
            if (token == null || token.access_token() == null) {
                throw new Auth0UnavailableException(new IllegalStateException("Auth0 returned no access token"));
            }
            var user = createUser(token.access_token(), name, email);
            if (user.isPresent()) {
                // Nobody knows the temporary password: the person chooses their own from this email.
                auth0.post().uri("/dbconnections/change_password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .body(Map.of("client_id", clientId, "email", email, "connection", connection))
                        .retrieve().toBodilessEntity();
            }
            return user;
        } catch (RestClientException e) {
            throw new Auth0UnavailableException(e);
        }
    }

    private Optional<String> createUser(String accessToken, String name, String email) {
        try {
            var created = auth0.post().uri("/api/v2/users")
                    .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("email", email, "name", name, "connection", connection,
                            "password", temporaryPassword(), "email_verified", false, "verify_email", false))
                    .retrieve().body(UserResponse.class);
            return Optional.of(created.user_id());
        } catch (HttpClientErrorException.Conflict alreadyExists) {
            // The person already has an Auth0 user (for example a client who signed up first): keep it.
            return Optional.empty();
        }
    }

    /** Long and random, with every character class Auth0's password policy may ask for. Never stored or shown. */
    private static String temporaryPassword() {
        var bytes = new byte[24];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes) + "aA1!";
    }

    record TokenResponse(String access_token) {}

    record UserResponse(String user_id) {}
}
