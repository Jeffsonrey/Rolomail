package com.rolomail.store;

import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.rolomail.TestcontainersConfiguration;
import com.rolomail.account.AppUser;
import com.rolomail.account.AppUserRepository;
import com.rolomail.account.Role;
import com.rolomail.account.TestTokens;
import org.hamcrest.Matchers;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

/** ROL-28: the store list the client chooses from, against the real security chain and PostgreSQL. */
@SpringBootTest
@Import({TestcontainersConfiguration.class, TestTokens.class})
class StoreApiTests {

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private AppUserRepository users;

    @Autowired
    private TestTokens tokens;

    @Autowired
    private JdbcTemplate jdbc;

    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        cleanUp();
        users.save(new AppUser("Paul Bouchard", "paul@nowhere.test", Role.BUSINESS_CLIENT, true));
        users.save(new AppUser("Marc Tremblay", "marc@rolomail.test", Role.SALES_REPRESENTATIVE, true));
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }

    @AfterEach
    void cleanUp() {
        users.deleteAll();
    }

    @Test
    void aBusinessClientGetsTheSixStoresInAFixedOrder() throws Exception {
        as("paul@nowhere.test")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(6))
                .andExpect(jsonPath("$[*].city").value(Matchers.contains(
                        "Beloeil", "Boucherville", "Brossard", "Greenfield Park", "Longueuil",
                        "Saint-Bruno-de-Montarville")))
                .andExpect(jsonPath("$[0].id").value(
                        jdbc.queryForObject("SELECT id FROM store WHERE city = 'Beloeil'", Long.class)))
                .andExpect(jsonPath("$[0].name").value("L'Équipeur Beloeil"))
                .andExpect(jsonPath("$[0].street").value("600 boulevard Sir-Wilfrid-Laurier"))
                .andExpect(jsonPath("$[0].postalCode").value("J3G 4J2"))
                .andExpect(jsonPath("$[0].phoneNumber").value("450-536-1010"));
    }

    @Test
    void otherSignedInRolesCanReadTheStores() throws Exception {
        as("marc@rolomail.test").andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(6));
    }

    @Test
    void anonymousCallsAreRefused() throws Exception {
        mvc.perform(get("/api/stores")).andExpect(status().isUnauthorized());
    }

    private ResultActions as(String email) throws Exception {
        var token = tokens.issue("auth0|" + email, email);
        return mvc.perform(get("/api/stores").header("Authorization", "Bearer " + token));
    }
}
