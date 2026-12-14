package com.rolomail.account;

import com.rolomail.client.Client;
import com.rolomail.client.ClientRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Account Controller, first endpoint (System Document: GET /api/me, all logged-in roles). */
@RestController
@RequestMapping("/api")
public class MeController {

    private final ClientRepository clients;
    private final AppUserRepository users;

    public MeController(ClientRepository clients, AppUserRepository users) {
        this.clients = clients;
        this.users = users;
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
        return new MeResponse(account.name(), account.email(), account.role(), account.clientId(), companyName,
                account.preferredLanguage());
    }

    @PutMapping("/me/language")
    public MeResponse updateLanguage(@Valid @RequestBody LanguageRequest request,
            @AuthenticationPrincipal SignedInAccount account) {
        var user = users.findById(account.id()).orElseThrow(AccountNotFoundException::new);
        user.setPreferredLanguage(PreferredLanguage.valueOf(request.language()));
        users.save(user);

        var companyName = account.hasCompany()
                ? clients.findById(account.clientId()).map(Client::getCompanyName).orElse(null)
                : null;
        var preferred = user.getPreferredLanguage();
        return new MeResponse(account.name(), account.email(), account.role(), account.clientId(), companyName,
                preferred);
    }

    public record LanguageRequest(@Pattern(regexp = "EN|FR", message = "Choose EN or FR.") String language) {}

    public record MeResponse(String name, String email, Role role, Long companyId, String companyName,
            PreferredLanguage preferredLanguage) {}
}
