package com.rolomail.account;

import com.rolomail.client.Coordinates;
import com.rolomail.client.GeocodingClient;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
class AccountRequestController {
    // These fields are single-line plain text. Reject markup delimiters and control characters.
    private static final String PLAIN_TEXT = "[^<>\\p{Cc}\\p{Zl}\\p{Zp}]+";
    private final JdbcTemplate jdbc;
    private final GeocodingClient geocoding;

    AccountRequestController(JdbcTemplate jdbc, GeocodingClient geocoding) {
        this.jdbc = jdbc;
        this.geocoding = geocoding;
    }

    record Receipt(boolean geocodingWarning) {}

    record Submission(
            @NotBlank @Size(max = 150) @Pattern(regexp = PLAIN_TEXT) String companyName,
            @NotBlank @Size(max = 100) @Pattern(regexp = PLAIN_TEXT) String contactName,
            @NotBlank @Size(max = 254) @Email
            @Pattern(regexp = "[^<>\\p{Cc}\\p{Z}@]+@[^\\s@.]+\\.[^\\s@]+") String email,
            @NotBlank @Size(max = 30) @Pattern(regexp = "(?:[ ().-]*[0-9]){10}[ ().-]*") String phone,
            @NotBlank @Size(max = 500) @Pattern(regexp = PLAIN_TEXT) String address) {}

    @PostMapping("/api/account-requests")
    @ResponseStatus(HttpStatus.CREATED)
    Receipt submit(@Valid @RequestBody Submission request) {
        // Avoid sending a duplicate request's address to the external provider.
        if (Boolean.TRUE.equals(jdbc.queryForObject("""
                SELECT EXISTS (SELECT 1 FROM app_user WHERE LOWER(email) = LOWER(?))
                    OR EXISTS (SELECT 1 FROM account_request WHERE LOWER(email) = LOWER(?) AND status = 'PENDING')
                """, Boolean.class, request.email(), request.email()))) {
            throw new DuplicateEmailException();
        }
        var coordinates = geocoding.lookupAddress(request.address());
        // BR-18: the partial unique index also handles concurrent guest submissions.
        int inserted = jdbc.update("""
                INSERT INTO account_request (company_name, contact_name, email, phone, address, latitude, longitude)
                SELECT ?, ?, LOWER(?), ?, ?, ?, ?
                WHERE NOT EXISTS (SELECT 1 FROM app_user WHERE LOWER(email) = LOWER(?))
                ON CONFLICT (LOWER(email)) WHERE status = 'PENDING' DO NOTHING
                """, request.companyName().strip(), request.contactName().strip(), request.email(),
                request.phone().replaceAll("\\D", ""), request.address(),
                coordinates.map(Coordinates::latitude).orElse(null),
                coordinates.map(Coordinates::longitude).orElse(null), request.email());
        if (inserted == 0) {
            throw new DuplicateEmailException();
        }
        return new Receipt(coordinates.isEmpty());
    }
}
