package com.rolomail.account;

import java.util.Arrays;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;

/**
 * Every /api call needs a valid Auth0 token AND an active RoloMail account (any role).
 * Which role may call which endpoint is written on the controller method, for example
 * {@code @PreAuthorize("hasRole('ADMINISTRATOR')")}. No token: 401. Wrong role or deactivated: 403.
 */
@Configuration
@EnableMethodSecurity
public class SecurityConfig {

    @Bean
    SecurityFilterChain securityFilterChain(
            HttpSecurity http,
            AccountAuthenticationConverter converter,
            AccountAccessDeniedHandler accessDenied) throws Exception {
        String[] roles = Arrays.stream(Role.values()).map(Role::name).toArray(String[]::new);
        return http
                .authorizeHttpRequests(requests -> requests
                        .requestMatchers("/actuator/health", "/error").permitAll()
                        .requestMatchers(org.springframework.http.HttpMethod.POST, "/api/auth/password-reset").permitAll()
                        .requestMatchers("/api/**").hasAnyRole(roles)
                        .anyRequest().denyAll())
                .oauth2ResourceServer(server -> server
                        .jwt(jwt -> jwt.jwtAuthenticationConverter(converter))
                        .accessDeniedHandler(accessDenied))
                // The API keeps no session and reads the token from the Authorization header, so CSRF does not apply.
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .csrf(AbstractHttpConfigurer::disable)
                .build();
    }
}
