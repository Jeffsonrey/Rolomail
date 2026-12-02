package com.rolomail.account;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.security.oauth2.jwt.BadJwtException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;

/**
 * Stands in for Auth0 in tests: {@link #issue} hands out a token for an Auth0 id and an email, and the
 * replaced {@link JwtDecoder} accepts only tokens handed out here. Everything after the decoder is the real code.
 */
@TestConfiguration(proxyBeanMethods = false)
public class TestTokens {

    private final Map<String, Jwt> issued = new ConcurrentHashMap<>();

    /** A token whose subject is {@code auth0Id}, with the email claim of the Auth0 Action (null = no claim). */
    public String issue(String auth0Id, String email) {
        var value = UUID.randomUUID().toString();
        var builder = Jwt.withTokenValue(value).header("alg", "none").subject(auth0Id)
                .issuedAt(Instant.now()).expiresAt(Instant.now().plusSeconds(300));
        if (email != null) {
            builder.claim(AccountAuthenticationConverter.EMAIL_CLAIM, email);
        }
        issued.put(value, builder.build());
        return value;
    }

    @Bean
    JwtDecoder testJwtDecoder() {
        return value -> {
            var jwt = issued.get(value);
            if (jwt == null) {
                throw new BadJwtException("Unknown test token");
            }
            return jwt;
        };
    }
}
