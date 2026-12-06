package com.rolomail.account;

import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

/** Sends Auth0's built-in database-connection password-reset email. */
@Service
public class Auth0PasswordResetService {

    private static final Logger LOGGER = LoggerFactory.getLogger(Auth0PasswordResetService.class);

    private final RestClient restClient;
    private final String domain;
    private final String clientId;
    private final String connection;

    public Auth0PasswordResetService(
            RestClient.Builder restClientBuilder,
            @Value("${auth0.domain:}") String domain,
            @Value("${auth0.client-id:}") String clientId,
            @Value("${auth0.connection:Username-Password-Authentication}") String connection) {
        this.domain = domain;
        this.clientId = clientId;
        this.connection = connection;
        String baseUrl = domain == null || domain.isBlank()
                ? "https://invalid-auth0-domain.local"
                : "https://" + domain.replaceFirst("^https?://", "").replaceAll("/$", "");
        this.restClient = restClientBuilder.clone().baseUrl(baseUrl).build();
    }

    public void sendResetEmail(String email) {
        if (domain == null || domain.isBlank() || clientId == null || clientId.isBlank()
                || connection == null || connection.isBlank()) {
            LOGGER.warn("Auth0 password reset is not configured; reset request was not sent.");
            return;
        }

        try {
            restClient.post()
                    .uri("/dbconnections/change_password")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("client_id", clientId, "email", email, "connection", connection))
                    .retrieve()
                    .toBodilessEntity();
        } catch (RestClientException exception) {
            // Hide provider status and response details: they may depend on whether an account
            // exists. Do not include the email or provider response in logs.
            LOGGER.warn("Auth0 did not accept a password reset request; provider response hidden.");
        }
    }
}
