package com.rolomail.account;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
class AccountRequestController {
    // These fields are single-line plain text. Reject markup delimiters and control characters.
    private static final String PLAIN_TEXT = "[^<>\\p{Cc}\\p{Zl}\\p{Zp}]+";
    private final AccountRequestRepository requests;

    AccountRequestController(AccountRequestRepository requests) {
        this.requests = requests;
    }

    record Submission(
            @NotBlank @Size(max = 150) @Pattern(regexp = PLAIN_TEXT) String companyName,
            @NotBlank @Size(max = 100) @Pattern(regexp = PLAIN_TEXT) String contactName,
            @NotBlank @Size(max = 254) @Email
            @Pattern(regexp = "[^<>\\p{Cc}\\p{Z}@]+@[^\\s@.]+\\.[^\\s@]+") String email,
            @NotBlank @Size(max = 30) @Pattern(regexp = "(?:[ ().-]*[0-9]){10}[ ().-]*") String phone,
            @NotBlank @Size(max = 500) @Pattern(regexp = PLAIN_TEXT) String address) {}

    @PostMapping("/api/account-requests")
    @ResponseStatus(HttpStatus.CREATED)
    void submit(@Valid @RequestBody Submission request) {
        if (!requests.insertIfAvailable(request)) {
            throw new DuplicateEmailException();
        }
    }
}
