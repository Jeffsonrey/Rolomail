package com.rolomail.account;

import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth/password-reset")
public class PasswordResetController {

    private static final PasswordResetResponse ACCEPTED = new PasswordResetResponse(
            "If an account exists for that email, a password reset link has been sent.");

    private final Auth0PasswordResetService passwordResetService;

    public PasswordResetController(Auth0PasswordResetService passwordResetService) {
        this.passwordResetService = passwordResetService;
    }

    @PostMapping
    public ResponseEntity<PasswordResetResponse> requestReset(@Valid @RequestBody PasswordResetRequest request) {
        passwordResetService.sendResetEmail(request.email());
        return ResponseEntity.accepted().body(ACCEPTED);
    }
}
