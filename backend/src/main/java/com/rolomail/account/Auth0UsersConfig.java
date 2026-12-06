package com.rolomail.account;

import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.util.StringUtils;
import org.springframework.web.client.RestClient;

/**
 * Uses the Auth0 Management API when its Machine-to-Machine credentials are set. Without them (local dev, CI,
 * tests) no Auth0 user is created: the person signs up in Auth0 with the same email and the first sign-in links them.
 */
@Configuration
class Auth0UsersConfig {

    private static final Logger LOG = LoggerFactory.getLogger(Auth0UsersConfig.class);

    @Bean
    Auth0Users auth0Users(
            @Value("${rolomail.auth0.management.domain:}") String domain,
            @Value("${rolomail.auth0.management.client-id:}") String clientId,
            @Value("${rolomail.auth0.management.client-secret:}") String clientSecret,
            @Value("${rolomail.auth0.management.connection:Username-Password-Authentication}") String connection) {
        if (StringUtils.hasText(domain) && StringUtils.hasText(clientId) && StringUtils.hasText(clientSecret)) {
            return new Auth0ManagementUsers(RestClient.builder(), domain, clientId, clientSecret, connection);
        }
        LOG.info("Auth0 Management API not configured: new accounts are linked by email on their first sign-in.");
        return (name, email) -> Optional.empty();
    }
}
