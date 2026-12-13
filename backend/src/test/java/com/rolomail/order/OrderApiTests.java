package com.rolomail.order;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.rolomail.TestcontainersConfiguration;
import com.rolomail.account.AppUser;
import com.rolomail.account.AppUserRepository;
import com.rolomail.account.Role;
import com.rolomail.account.TestTokens;
import com.rolomail.client.Client;
import com.rolomail.client.ClientRepository;
import com.rolomail.client.ContactInformation;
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
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import tools.jackson.databind.json.JsonMapper;

/** ROL-26 and ROL-28 acceptance criteria against the real security chain and PostgreSQL. Auth0 itself is replaced. */
@SpringBootTest
@Import({TestcontainersConfiguration.class, TestTokens.class})
class OrderApiTests {

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private AppUserRepository users;

    @Autowired
    private ClientRepository clients;

    @Autowired
    private OrderRepository orders;

    @Autowired
    private TestTokens tokens;

    @Autowired
    private JdbcTemplate jdbc;

    private final JsonMapper json = JsonMapper.builder().build();

    private MockMvc mvc;
    private Client abc;
    private Client xyz;

    @BeforeEach
    void setUp() {
        cleanUp();
        abc = company("ABC Construction", "contact@abc.test");
        xyz = company("XYZ Transport", "contact@xyz.test");
        users.save(new AppUser("Julie Tremblay", "julie@abc.test", Role.BUSINESS_CLIENT, true, abc.getId()));
        users.save(new AppUser("Luc Roy", "luc@abc.test", Role.BUSINESS_CLIENT, true, abc.getId()));
        users.save(new AppUser("Nora Diaz", "nora@xyz.test", Role.BUSINESS_CLIENT, true, xyz.getId()));
        users.save(new AppUser("Paul Bouchard", "paul@nowhere.test", Role.BUSINESS_CLIENT, true));
        users.save(new AppUser("Marc Tremblay", "marc@rolomail.test", Role.SALES_REPRESENTATIVE, true));
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }

    /** Orders point to accounts and companies, which other test classes delete. */
    @AfterEach
    void cleanUp() {
        orders.deleteAll();
        users.deleteAll();
        clients.deleteAll();
    }

    // Criterion 1: the server knows the company of a Business Client.
    @Test
    void meGivesTheCompanyOfABusinessClient() throws Exception {
        as("julie@abc.test", get("/api/me"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.companyId").value(abc.getId()))
                .andExpect(jsonPath("$.companyName").value("ABC Construction"));
    }

    // Criterion 2: without a company, the app is told so and no draft can be started.
    @Test
    void aBusinessClientWithoutACompanyCannotStartADraft() throws Exception {
        as("paul@nowhere.test", get("/api/me"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.companyId").value(Matchers.nullValue()))
                .andExpect(jsonPath("$.companyName").value(Matchers.nullValue()));
        as("paul@nowhere.test", post("/api/orders/drafts"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("company_required"));
        as("paul@nowhere.test", get("/api/orders/{id}", 1))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("company_required"));
        assertThat(orders.count()).isZero();
    }

    // Criterion 3: the draft is saved as DRAFT for the company and can be read again, also by a colleague.
    @Test
    void aDraftIsSavedForTheCompanyAndCanBeReadAgain() throws Exception {
        var id = createDraft("julie@abc.test");

        as("julie@abc.test", get("/api/orders/{id}", id))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("DRAFT"))
                .andExpect(jsonPath("$.companyId").value(abc.getId()))
                .andExpect(jsonPath("$.pickUpStoreId").value(Matchers.nullValue()))
                .andExpect(jsonPath("$.itemCount").value(0));
        as("luc@abc.test", get("/api/orders/{id}", id)).andExpect(status().isOk());

        var saved = orders.findById(id).orElseThrow();
        assertThat(saved.getClientId()).isEqualTo(abc.getId());
        assertThat(saved.getStatus()).isEqualTo(OrderStatus.DRAFT);
    }

    // Criterion 4: a draft of another company is refused, the same way as an id that does not exist.
    @Test
    void aDraftOfAnotherCompanyIsRefused() throws Exception {
        var id = createDraft("julie@abc.test");

        as("nora@xyz.test", get("/api/orders/{id}", id))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("order_not_found"));
        as("nora@xyz.test", get("/api/orders/{id}", id + 1000))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("order_not_found"));
    }

    // The company comes from the account: a company id sent in the request is ignored.
    @Test
    void aCompanyIdInTheRequestIsIgnored() throws Exception {
        as("nora@xyz.test", post("/api/orders/drafts")
                        .contentType("application/json")
                        .content("{\"companyId\": " + abc.getId() + ", \"clientId\": " + abc.getId() + "}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.companyId").value(xyz.getId()));
    }

    @Test
    void otherRolesAndAnonymousCallsAreRefused() throws Exception {
        as("marc@rolomail.test", post("/api/orders/drafts"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        mvc.perform(post("/api/orders/drafts")).andExpect(status().isUnauthorized());
    }

    // ROL-28, criterion 1: the client chooses one of the six stores and the draft keeps it.
    @Test
    void theDraftKeepsTheChosenPickUpStore() throws Exception {
        var id = createDraft("julie@abc.test");
        var brossard = storeId("Brossard");

        choose("julie@abc.test", id, "{\"storeId\": " + brossard + "}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pickUpStoreId").value(brossard));

        as("luc@abc.test", get("/api/orders/{id}", id))
                .andExpect(jsonPath("$.pickUpStoreId").value(brossard));
        assertThat(orders.findById(id).orElseThrow().getPickUpStoreId()).isEqualTo(brossard);
    }

    // ROL-28, criterion 2: no store chosen is refused with a code the app turns into a message.
    @Test
    void noStoreIsRefusedWithAMessageCode() throws Exception {
        var id = createDraft("julie@abc.test");

        choose("julie@abc.test", id, "{}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("store_required"))
                .andExpect(jsonPath("$.fieldErrors.storeId").value("required"));
        choose("julie@abc.test", id, "{\"storeId\": null}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("store_required"));
        assertThat(orders.findById(id).orElseThrow().getPickUpStoreId()).isNull();
    }

    // The server checks the store: only one of the active franchise stores.
    @Test
    void aStoreThatIsNotAnActiveFranchiseStoreIsRefused() throws Exception {
        var id = createDraft("julie@abc.test");
        var unknown = jdbc.queryForObject("SELECT MAX(id) + 1000 FROM store", Long.class);

        choose("julie@abc.test", id, "{\"storeId\": " + unknown + "}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("store_not_found"));
        assertThat(orders.findById(id).orElseThrow().getPickUpStoreId()).isNull();
    }

    @Test
    void aStoreCannotBeChosenOnADraftOfAnotherCompany() throws Exception {
        var id = createDraft("julie@abc.test");

        choose("nora@xyz.test", id, "{\"storeId\": " + storeId("Brossard") + "}")
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("order_not_found"));
        choose("paul@nowhere.test", id, "{\"storeId\": " + storeId("Brossard") + "}")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("company_required"));
        assertThat(orders.findById(id).orElseThrow().getPickUpStoreId()).isNull();
    }

    @Test
    void otherRolesAndAnonymousCallsCannotChooseAStore() throws Exception {
        var id = createDraft("julie@abc.test");
        var body = "{\"storeId\": " + storeId("Brossard") + "}";

        choose("marc@rolomail.test", id, body).andExpect(status().isForbidden());
        mvc.perform(put("/api/orders/{id}/pick-up-store", id).contentType("application/json").content(body))
                .andExpect(status().isUnauthorized());
    }

    private ResultActions choose(String email, long orderId, String body) throws Exception {
        return as(email, put("/api/orders/{id}/pick-up-store", orderId).contentType("application/json").content(body));
    }

    private long storeId(String city) {
        return jdbc.queryForObject("SELECT id FROM store WHERE city = ?", Long.class, city);
    }

    private long createDraft(String email) throws Exception {
        var body = as(email, post("/api/orders/drafts"))
                .andExpect(status().isCreated())
                .andExpect(header().string("Location", Matchers.startsWith("/api/orders/")))
                .andExpect(jsonPath("$.status").value("DRAFT"))
                .andReturn().getResponse().getContentAsString();
        return json.readTree(body).get("id").asLong();
    }

    private ResultActions as(String email, MockHttpServletRequestBuilder request) throws Exception {
        var token = tokens.issue("auth0|" + email, email);
        return mvc.perform(request.header("Authorization", "Bearer " + token));
    }

    private Client company(String name, String email) {
        return clients.save(new Client(name, "Contact", null, null,
                new ContactInformation(email, "450-555-0100", "1 rue Principale", "Longueuil", "QC", "J4K 1A1",
                        null, null)));
    }
}
