package com.rolomail.account;

import com.rolomail.client.Client;
import com.rolomail.client.ClientRepository;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Account Controller, first endpoint (System Document: GET /api/me, all logged-in roles). */
@RestController
@RequestMapping("/api")
public class MeController {

    private final ClientRepository clients;

    public MeController(ClientRepository clients) {
        this.clients = clients;
    }

    /**
     * Called by the Angular app right after the Auth0 sign-in to know the name and the home page of the role.
     * A Business Client also gets their company (ROL-26); both company fields are null without one.
     */
    @GetMapping("/me")
    public MeResponse me(@AuthenticationPrincipal SignedInAccount account) {
        var companyName = account.hasCompany()
                ? clients.findById(account.clientId()).map(Client::getCompanyName).orElse(null)
                : null;
        return new MeResponse(account.name(), account.email(), account.role(), account.clientId(), companyName);
    }

    public record MeResponse(String name, String email, Role role, Long companyId, String companyName) {}
}
