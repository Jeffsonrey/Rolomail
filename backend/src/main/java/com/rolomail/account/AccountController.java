package com.rolomail.account;

import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Account management (System Document, Account Controller): Administrator only, other roles get 403. */
@RestController
@RequestMapping("/api/accounts")
class AccountController {

    private final AccountService accounts;

    AccountController(AccountService accounts) {
        this.accounts = accounts;
    }

    /** For the company picker of the form. Separate from /api/clients, which belongs to Sales Representatives (UC-01). */
    @GetMapping("/companies")
    @PreAuthorize("hasRole('ADMINISTRATOR')")
    List<CompanyOption> companies() {
        return accounts.companies();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasRole('ADMINISTRATOR')")
    AccountResponse create(@Valid @RequestBody CreateAccountRequest request,
            @AuthenticationPrincipal SignedInAccount administrator) {
        return accounts.create(request, administrator);
    }

    @GetMapping
    @PreAuthorize("hasRole('ADMINISTRATOR')")
    List<AccountResponse> findAll() {
        return accounts.findAll();
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasRole('ADMINISTRATOR')")
    AccountDetails findById(@PathVariable Long id) {
        return accounts.findById(id);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMINISTRATOR')")
    AccountDetails update(@PathVariable Long id, @Valid @RequestBody UpdateAccountRequest request,
            @AuthenticationPrincipal SignedInAccount administrator) {
        return accounts.update(id, request, administrator);
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasRole('ADMINISTRATOR')")
    AccountDetails setActive(@PathVariable Long id, @Valid @RequestBody AccountStatusRequest request,
            @AuthenticationPrincipal SignedInAccount administrator) {
        return accounts.setActive(id, request.active(), administrator);
    }
}
