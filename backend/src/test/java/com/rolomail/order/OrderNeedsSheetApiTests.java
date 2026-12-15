package com.rolomail.order;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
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
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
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

/** ROL-74 acceptance criteria (fill in the needs sheet) against the real security chain and PostgreSQL. */
@SpringBootTest
@Import({TestcontainersConfiguration.class, TestTokens.class})
class OrderNeedsSheetApiTests {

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
    private Long polo;
    private Long boots;
    private Long oldCap;

    @BeforeEach
    void setUp() {
        cleanUp();
        abc = company("ABC Construction", "contact@abc.test");
        var xyz = company("XYZ Transport", "contact@xyz.test");
        users.save(new AppUser("Julie Tremblay", "julie@abc.test", Role.BUSINESS_CLIENT, true, abc.getId()));
        users.save(new AppUser("Luc Roy", "luc@abc.test", Role.BUSINESS_CLIENT, true, abc.getId()));
        users.save(new AppUser("Nora Diaz", "nora@xyz.test", Role.BUSINESS_CLIENT, true, xyz.getId()));
        users.save(new AppUser("Paul Bouchard", "paul@nowhere.test", Role.BUSINESS_CLIENT, true));
        users.save(new AppUser("Marc Tremblay", "marc@rolomail.test", Role.SALES_REPRESENTATIVE, true));
        polo = product("Polo shirt", "NS-POLO", "FRONT_TOP_LEFT", true, new String[] {"M", "L"},
                new String[] {"Navy", "Black"});
        boots = product("Work boots", "NS-BOOT", "NONE", true, new String[] {"10"}, new String[] {});
        oldCap = product("Old cap", "NS-CAP", "BIG_FRONT", false, new String[] {"One size"}, new String[] {});
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }

    /** Lines point to products, orders to accounts and companies, which other test classes delete. */
    @AfterEach
    void cleanUp() {
        orders.deleteAll();
        users.deleteAll();
        clients.deleteAll();
        jdbc.update("DELETE FROM product WHERE style_number LIKE 'NS-%'");
    }

    // Criterion 1: the product is added with quantity, size, colour and notes, and the draft can be reopened.
    @Test
    void aProductIsAddedToTheDraftWhichCanBeReopened() throws Exception {
        as("julie@abc.test", get("/api/orders/drafts/current"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("order_not_found"));
        var id = createDraft("julie@abc.test");

        addItem("julie@abc.test", id, """
                {"productId": %d, "size": "L", "colour": "Navy", "quantity": 15, "notes": "Logo 8 cm wide"}"""
                .formatted(polo))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.itemCount").value(1))
                .andExpect(jsonPath("$.items[0].productId").value(polo))
                .andExpect(jsonPath("$.items[0].productName").value("Polo shirt"))
                .andExpect(jsonPath("$.items[0].category").value("TOPS"))
                .andExpect(jsonPath("$.items[0].imageUrl").value("/api/products/" + polo + "/image?v=v1"))
                .andExpect(jsonPath("$.items[0].size").value("L"))
                .andExpect(jsonPath("$.items[0].colour").value("Navy"))
                .andExpect(jsonPath("$.items[0].quantity").value(15))
                .andExpect(jsonPath("$.items[0].notes").value("Logo 8 cm wide"));
        addItem("julie@abc.test", id, """
                {"productId": %d, "size": "10", "quantity": 2}""".formatted(boots))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.items[1].colour").value(Matchers.nullValue()))
                .andExpect(jsonPath("$.items[1].notes").value(Matchers.nullValue()));

        // Reopened later, also by a colleague of the same company.
        as("luc@abc.test", get("/api/orders/drafts/current"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(id))
                .andExpect(jsonPath("$.status").value("DRAFT"))
                .andExpect(jsonPath("$.itemCount").value(2))
                .andExpect(jsonPath("$.items[0].productName").value("Polo shirt"))
                .andExpect(jsonPath("$.items[1].productName").value("Work boots"));
        var saved = jdbc.queryForMap(
                "SELECT id, size, colour, quantity, notes FROM order_item WHERE product_id = ?", polo);
        as("julie@abc.test", get("/api/orders/{id}", id))
                .andExpect(jsonPath("$.items[0].id").value(saved.get("id")));
        assertThat(saved).containsEntry("size", "L").containsEntry("colour", "Navy")
                .containsEntry("quantity", 15).containsEntry("notes", "Logo 8 cm wide");
    }

    // Criterion 2 (BR-20): the place is the product's and shown; a place sent by the client is ignored.
    @Test
    void theEmbroideryPlaceIsShownAndCannotBeChanged() throws Exception {
        var id = createDraft("julie@abc.test");

        addItem("julie@abc.test", id, """
                {"productId": %d, "size": "M", "colour": "Black", "quantity": 3,
                 "embroideryPlace": "BACK", "place": "BIG_BACK"}""".formatted(polo))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.items[0].embroideryPlace").value("FRONT_TOP_LEFT"));

        as("julie@abc.test", get("/api/orders/{id}", id))
                .andExpect(jsonPath("$.items[0].embroideryPlace").value("FRONT_TOP_LEFT"));
        assertThat(jdbc.queryForObject("SELECT embroidery_place FROM product WHERE id = ?", String.class, polo))
                .isEqualTo("FRONT_TOP_LEFT");
    }

    // Criterion 3 (BR-13): an inactive product is refused and nothing is added.
    @Test
    void anInactiveProductIsRefused() throws Exception {
        var id = createDraft("julie@abc.test");

        addItem("julie@abc.test", id, """
                {"productId": %d, "size": "One size", "quantity": 1}""".formatted(oldCap))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("product_inactive"))
                .andExpect(jsonPath("$.fieldErrors.productId").value("inactive"));
        assertThat(itemCount(id)).isZero();
    }

    @Test
    void aMissingOrUnknownProductIsRefused() throws Exception {
        var id = createDraft("julie@abc.test");

        addItem("julie@abc.test", id, "{\"size\": \"L\", \"quantity\": 1}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("product_not_found"));
        addItem("julie@abc.test", id, "{\"productId\": %d, \"size\": \"L\", \"quantity\": 1}".formatted(polo + 1000))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.productId").value("not_found"));
        assertThat(itemCount(id)).isZero();
    }

    // The server checks every field against the product and the limits.
    @Test
    void aSizeColourQuantityOrNotesOutsideTheRulesAreRefused() throws Exception {
        var id = createDraft("julie@abc.test");

        addItem("julie@abc.test", id, """
                {"productId": %d, "size": "XL", "colour": "Pink", "quantity": 0, "notes": "%s"}"""
                .formatted(polo, "a".repeat(501)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("invalid_item"))
                .andExpect(jsonPath("$.fieldErrors.size").value("not_available"))
                .andExpect(jsonPath("$.fieldErrors.colour").value("not_available"))
                .andExpect(jsonPath("$.fieldErrors.quantity").value("min"))
                .andExpect(jsonPath("$.fieldErrors.notes").value("too_long"));
        addItem("julie@abc.test", id, """
                {"productId": %d, "size": "L", "quantity": 1.5}""".formatted(polo))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.colour").value("required"))
                .andExpect(jsonPath("$.fieldErrors.quantity").value("whole_number"));
        addItem("julie@abc.test", id, """
                {"productId": %d, "size": "L", "colour": "Navy", "quantity": 10000}""".formatted(polo))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.quantity").value("max"));
        assertThat(itemCount(id)).isZero();
    }

    @Test
    void onlyADraftTakesNewProducts() throws Exception {
        var id = createDraft("julie@abc.test");
        jdbc.update("UPDATE customer_order SET status = 'REVIEWED' WHERE id = ?", id);

        addItem("julie@abc.test", id, """
                {"productId": %d, "size": "L", "colour": "Navy", "quantity": 1}""".formatted(polo))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("order_not_draft"));
        as("julie@abc.test", get("/api/orders/drafts/current")).andExpect(status().isNotFound());
    }

    // Own company only: another company's draft is not found, and its current draft is not shown.
    @Test
    void anotherCompanyCannotAddToOrReopenTheDraft() throws Exception {
        var id = createDraft("julie@abc.test");
        var body = """
                {"productId": %d, "size": "L", "colour": "Navy", "quantity": 1}""".formatted(polo);

        addItem("nora@xyz.test", id, body)
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("order_not_found"));
        as("nora@xyz.test", get("/api/orders/drafts/current")).andExpect(status().isNotFound());
        addItem("paul@nowhere.test", id, body)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("company_required"));
        as("paul@nowhere.test", get("/api/orders/drafts/current"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("company_required"));
        assertThat(itemCount(id)).isZero();
    }

    // A company keeps a single draft: a colleague starting one gets the draft the company already has.
    @Test
    void aColleagueStartingADraftGetsTheSameOne() throws Exception {
        var id = createDraft("julie@abc.test");

        assertThat(createDraft("luc@abc.test")).isEqualTo(id);
        assertThat(createDraft("nora@xyz.test")).isNotEqualTo(id);
        assertThat(drafts(abc.getId())).isEqualTo(1);
    }

    // Two colleagues adding their first product at the same time still share one draft.
    @Test
    void twoColleaguesStartingADraftAtTheSameTimeShareIt() throws Exception {
        var start = new CountDownLatch(1);
        Callable<Long> julie = () -> {
            start.await();
            return createDraft("julie@abc.test");
        };
        Callable<Long> luc = () -> {
            start.await();
            return createDraft("luc@abc.test");
        };
        try (var pool = Executors.newFixedThreadPool(2)) {
            var first = pool.submit(julie);
            var second = pool.submit(luc);
            start.countDown();

            assertThat(first.get()).isEqualTo(second.get());
        }
        assertThat(drafts(abc.getId())).isEqualTo(1);
    }

    @Test
    void otherRolesAndAnonymousCallsAreRefused() throws Exception {
        var id = createDraft("julie@abc.test");
        var body = """
                {"productId": %d, "size": "L", "colour": "Navy", "quantity": 1}""".formatted(polo);

        addItem("marc@rolomail.test", id, body).andExpect(status().isForbidden());
        as("marc@rolomail.test", get("/api/orders/drafts/current")).andExpect(status().isForbidden());
        mvc.perform(post("/api/orders/{id}/items", id).contentType("application/json").content(body))
                .andExpect(status().isUnauthorized());
        mvc.perform(get("/api/orders/drafts/current")).andExpect(status().isUnauthorized());
        assertThat(itemCount(id)).isZero();
    }

    private int drafts(long companyId) {
        return jdbc.queryForObject("SELECT count(*) FROM customer_order WHERE client_id = ? AND status = 'DRAFT'",
                Integer.class, companyId);
    }

    private int itemCount(long orderId) {
        return jdbc.queryForObject("SELECT count(*) FROM order_item WHERE order_id = ?", Integer.class, orderId);
    }

    private ResultActions addItem(String email, long orderId, String body) throws Exception {
        return as(email, post("/api/orders/{id}/items", orderId).contentType("application/json").content(body));
    }

    private long createDraft(String email) throws Exception {
        var body = as(email, post("/api/orders/drafts"))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return json.readTree(body).get("id").asLong();
    }

    private ResultActions as(String email, MockHttpServletRequestBuilder request) throws Exception {
        var token = tokens.issue("auth0|" + email, email);
        return mvc.perform(request.header("Authorization", "Bearer " + token));
    }

    private Long product(String name, String styleNumber, String place, boolean active, String[] sizes,
            String[] colours) {
        var id = jdbc.queryForObject("""
                INSERT INTO product (name, style_number, category, base_price, image_data_url, embroidery_place,
                                     image_version, active)
                VALUES (?, ?, 'TOPS', 24.00, 'data:image/png;base64,AA==', ?, 'v1', ?)
                RETURNING id""", Long.class, name, styleNumber, place, active);
        for (var size : sizes) {
            jdbc.update("INSERT INTO product_size (product_id, name, extra_price) VALUES (?, ?, 0)", id, size);
        }
        for (var colour : colours) {
            jdbc.update("INSERT INTO product_colour (product_id, name) VALUES (?, ?)", id, colour);
        }
        return id;
    }

    private Client company(String name, String email) {
        return clients.save(new Client(name, "Contact", null, null,
                new ContactInformation(email, "450-555-0100", "1 rue Principale", "Longueuil", "QC", "J4K 1A1",
                        null, null)));
    }
}
