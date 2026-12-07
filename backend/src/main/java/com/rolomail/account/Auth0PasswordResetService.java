package com.rolomail.account;

import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

/** Sends Auth0's built-in database-connection password-reset email. */
@Service
public class Auth0PasswordResetService {

    private static final Logger LOGGER = LoggerFactory.getLogger(Auth0PasswordResetService.class);
    private static final long COOLDOWN_NANOS = Duration.ofMinutes(1).toNanos();
    private static final int MAX_TRACKED_ADDRESSES = 1_000;

    private final RestClient restClient;
    private final String issuer;
    private final String clientId;
    private final String connection;
    private final Map<String, Long> recentRequests = new LinkedHashMap<>();

    @Autowired
    public Auth0PasswordResetService(
            RestClient.Builder restClientBuilder,
            @Value("${spring.security.oauth2.resourceserver.jwt.issuer-uri:}") String issuer,
            @Value("${auth0.client-id:}") String clientId,
            @Value("${auth0.connection:Username-Password-Authentication}") String connection) {
        this(restClientBuilder.clone().requestFactory(requestFactory()).build(), issuer, clientId, connection);
    }

    Auth0PasswordResetService(RestClient restClient, String issuer, String clientId, String connection) {
        this.restClient = restClient;
        this.issuer = issuer;
        this.clientId = clientId;
        this.connection = connection;
    }

    private static SimpleClientHttpRequestFactory requestFactory() {
        var factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(2));
        factory.setReadTimeout(Duration.ofSeconds(5));
        return factory;
    }

    public void sendResetEmail(String email) {
        if (issuer.isBlank() || clientId.isBlank() || connection.isBlank()) {
            LOGGER.warn("Auth0 password reset is not configured; reset request was not sent.");
            return;
        }
        if (!reserveRequest(email)) {
            return;
        }

        try {
            restClient.post()
                    .uri(issuer.replaceAll("/+$", "") + "/dbconnections/change_password")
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

    private synchronized boolean reserveRequest(String email) {
        long now = System.nanoTime();
        var entries = recentRequests.values().iterator();
        // Requests are in insertion order, so stop at the first unexpired entry.
        while (entries.hasNext() && now - entries.next() >= COOLDOWN_NANOS) {
            entries.remove();
        }

        String key = email.toLowerCase(Locale.ROOT);
        if (recentRequests.containsKey(key) || recentRequests.size() >= MAX_TRACKED_ADDRESSES) {
            return false;
        }
        recentRequests.put(key, now);
        return true;
    }
}
