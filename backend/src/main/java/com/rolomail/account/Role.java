package com.rolomail.account;

/** The four roles of RoloMail. A user has exactly one (System Document, Identity & Access). */
public enum Role {
    BUSINESS_CLIENT,
    SALES_REPRESENTATIVE,
    EMBROIDERY_EMPLOYEE,
    ADMINISTRATOR;

    /** Name Spring Security checks with {@code hasRole('ADMINISTRATOR')}. */
    public String authority() {
        return "ROLE_" + name();
    }
}
