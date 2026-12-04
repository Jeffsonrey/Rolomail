package com.rolomail.account;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Account Controller, first endpoint (System Document: GET /api/me, all logged-in roles). */
@RestController
@RequestMapping("/api")
public class MeController {

    /** Called by the Angular app right after the Auth0 sign-in to know the name and the home page of the role. */
    @GetMapping("/me")
    public MeResponse me(@AuthenticationPrincipal SignedInAccount account) {
        return new MeResponse(account.name(), account.email(), account.role());
    }

    public record MeResponse(String name, String email, Role role) {}
}
