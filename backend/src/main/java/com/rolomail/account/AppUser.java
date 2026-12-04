package com.rolomail.account;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** A person who can sign in. Auth0 proves who they are; the role and the active flag are kept here. */
@Entity
@Table(name = "app_user")
public class AppUser {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "auth0_id")
    private String auth0Id;

    private String name;

    private String email;

    @Enumerated(EnumType.STRING)
    private Role role;

    private boolean active;

    protected AppUser() {
        // for JPA
    }

    public AppUser(String name, String email, Role role, boolean active) {
        this.name = name;
        this.email = email;
        this.role = role;
        this.active = active;
    }

    /** Saves the Auth0 id on the first sign-in, so later sign-ins find the account by id. */
    void linkAuth0Id(String auth0Id) {
        this.auth0Id = auth0Id;
    }

    public Long getId() {
        return id;
    }

    public String getAuth0Id() {
        return auth0Id;
    }

    public String getName() {
        return name;
    }

    public String getEmail() {
        return email;
    }

    public Role getRole() {
        return role;
    }

    public boolean isActive() {
        return active;
    }
}
