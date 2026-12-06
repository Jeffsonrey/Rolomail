package com.rolomail.account;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.http.MediaType;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.stereotype.Component;

/**
 * Writes the 403 answer. The Angular app reads the code: ACCOUNT_DEACTIVATED signs the person out and shows
 * the "Account deactivated" banner (also used when Auth0 knows the person but RoloMail has no account);
 * FORBIDDEN means an active account called an endpoint of another role.
 */
@Component
public class AccountAccessDeniedHandler implements AccessDeniedHandler {

    @Override
    public void handle(HttpServletRequest request, HttpServletResponse response, AccessDeniedException denied)
            throws IOException {
        var signedIn = SecurityContextHolder.getContext().getAuthentication() instanceof AccountAuthentication auth
                && auth.account().isPresent();
        response.setStatus(HttpServletResponse.SC_FORBIDDEN);
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.getWriter().write(signedIn ? "{\"code\":\"FORBIDDEN\"}" : "{\"code\":\"ACCOUNT_DEACTIVATED\"}");
    }
}
