package com.rolomail.account;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Test-only endpoints, one per role, protected the same way the real controllers of later tickets will be.
 * Lives in src/test, so it never exists in the running application.
 */
@RestController
@RequestMapping("/api/test")
class RoleTestController {

    @GetMapping("/business-client")
    @PreAuthorize("hasRole('BUSINESS_CLIENT')")
    String businessClient() {
        return "ok";
    }

    @GetMapping("/sales-representative")
    @PreAuthorize("hasRole('SALES_REPRESENTATIVE')")
    String salesRepresentative() {
        return "ok";
    }

    @GetMapping("/embroidery-employee")
    @PreAuthorize("hasRole('EMBROIDERY_EMPLOYEE')")
    String embroideryEmployee() {
        return "ok";
    }

    @GetMapping("/administrator")
    @PreAuthorize("hasRole('ADMINISTRATOR')")
    String administrator() {
        return "ok";
    }
}
