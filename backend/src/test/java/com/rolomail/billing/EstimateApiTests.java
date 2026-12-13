package com.rolomail.billing;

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
import com.rolomail.order.OrderRepository;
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

/**
 * ROL-75 acceptance criterion against the real security chain and PostgreSQL. Moving an order to REVIEWED comes
 * with ROL-32, so the tests write the order straight into the database.
 */
@SpringBootTest
@Import({TestcontainersConfiguration.class, TestTokens.class})
class EstimateApiTests {

    private static final String SALES = "marc-estimate@rolomail.test";

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private AppUserRepository users;

    @Autowired
    private ClientRepository clients;

    @Autowired
    private OrderRepository orders;

    @Autowired
    private EstimateRepository estimates;

    @Autowired
    private TestTokens tokens;

    @Autowired
    private JdbcTemplate jdbc;

    private MockMvc mvc;
    private Client gagne;
    private Long salesId;
    private Long polo;
    private Long hoodie;

    @BeforeEach
    void setUp() {
        cleanUp();
        gagne = company("Les Entreprises Gagné", "contact@gagne.test");
        salesId = users.save(new AppUser("Marc Tremblay", SALES, Role.SALES_REPRESENTATIVE, true)).getId();
        users.save(new AppUser("Julie Gagné", "julie@gagne.test", Role.BUSINESS_CLIENT, true, gagne.getId()));
        polo = product("Work polo", "EST-POLO", "20.00", "10", "L", "2.00");
        hoodie = product("Hoodie", "EST-HOOD", "40.00", "10", "M", "0.00");
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }

    /** Estimates point to orders, orders to products, accounts and companies, which other test classes delete. */
    @AfterEach
    void cleanUp() {
        estimates.deleteAll();
        orders.deleteAll();
        jdbc.update("DELETE FROM product WHERE style_number LIKE 'EST-%'");
        users.deleteAll();
        clients.deleteAll();
    }

    // The criterion: a DRAFT estimate with the product lines, both discounts, the subtotal after discounts and taxes.
    @Test
    void generatesTheStandardEstimateOfAReviewedOrder() throws Exception {
        var orderId = order(gagne.getId(), "REVIEWED");
        item(orderId, polo, "L", 30);
        item(orderId, hoodie, "M", 10);

        as(SALES, post("/api/orders/{id}/estimate", orderId))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("DRAFT"))
                .andExpect(jsonPath("$.orderId").value(orderId))
                .andExpect(jsonPath("$.companyName").value("Les Entreprises Gagné"))
                .andExpect(jsonPath("$.lines.length()").value(3))
                .andExpect(jsonPath("$.lines[0].type").value("PRODUCT"))
                .andExpect(jsonPath("$.lines[0].description").value("Work polo (L)"))
                .andExpect(jsonPath("$.lines[0].quantity").value(30))
                .andExpect(jsonPath("$.lines[0].unitPrice").value(22.00))
                .andExpect(jsonPath("$.lines[0].lineTotal").value(660.00))
                .andExpect(jsonPath("$.lines[1].description").value("Hoodie (M)"))
                .andExpect(jsonPath("$.lines[1].lineTotal").value(400.00))
                .andExpect(jsonPath("$.lines[2].type").value("EMBROIDERY"))
                .andExpect(jsonPath("$.lines[2].quantity").value(40))
                .andExpect(jsonPath("$.lines[2].lineTotal").value(0.00))
                .andExpect(jsonPath("$.subtotal").value(1060.00))
                .andExpect(jsonPath("$.productDiscountPercent").value(10))
                .andExpect(jsonPath("$.productDiscountAmount").value(106.00))
                .andExpect(jsonPath("$.embroideryDiscountPercent").value(10))
                .andExpect(jsonPath("$.embroideryDiscountAmount").value(0.00))
                .andExpect(jsonPath("$.subtotalAfterDiscounts").value(954.00))
                .andExpect(jsonPath("$.gstAmount").value(47.70))
                .andExpect(jsonPath("$.qstAmount").value(95.16))
                .andExpect(jsonPath("$.totalAmount").value(1096.86));

        var saved = estimates.findFirstByOrderIdOrderByIdDesc(orderId).orElseThrow();
        assertThat(saved.getPreparedBy()).isEqualTo(salesId);
        as(SALES, get("/api/orders/{id}/estimate", orderId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(saved.getId()))
                .andExpect(jsonPath("$.totalAmount").value(1096.86));
    }

    @Test
    void productsWithDifferentDiscountsShowNoSinglePercentage() throws Exception {
        jdbc.update("UPDATE product SET standard_discount = 15 WHERE id = ?", hoodie);
        var orderId = order(gagne.getId(), "REVIEWED");
        item(orderId, polo, "L", 30);
        item(orderId, hoodie, "M", 10);

        as(SALES, post("/api/orders/{id}/estimate", orderId))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.productDiscountPercent").value(Matchers.nullValue()))
                .andExpect(jsonPath("$.lines[1].discountPercent").value(15))
                .andExpect(jsonPath("$.productDiscountAmount").value(126.00));
    }

    @Test
    void onlyAReviewedOrderGetsAnEstimate() throws Exception {
        var orderId = order(gagne.getId(), "DRAFT");
        item(orderId, polo, "L", 30);

        as(SALES, post("/api/orders/{id}/estimate", orderId))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("order_not_reviewed"));
        assertThat(estimates.count()).isZero();
    }

    // Negotiated prices come with ROL-34.
    @Test
    void aNegotiatedClientIsRefusedForNow() throws Exception {
        jdbc.update("UPDATE client SET price_level = 'NEGOTIATED', approved_credit = 5000 WHERE id = ?",
                gagne.getId());
        var orderId = order(gagne.getId(), "REVIEWED");
        item(orderId, polo, "L", 30);

        as(SALES, post("/api/orders/{id}/estimate", orderId))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("standard_client_only"));
    }

    // BR-03: a product without a price for the ordered size gets no estimate.
    @Test
    void aSizeThatIsNoLongerPricedIsRefused() throws Exception {
        var orderId = order(gagne.getId(), "REVIEWED");
        item(orderId, polo, "L", 30);
        jdbc.update("DELETE FROM product_size WHERE product_id = ? AND name = 'L'", polo);

        as(SALES, post("/api/orders/{id}/estimate", orderId))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("size_not_priced"));
        assertThat(estimates.count()).isZero();
    }

    @Test
    void anEmptyOrderIsRefused() throws Exception {
        var orderId = order(gagne.getId(), "REVIEWED");

        as(SALES, post("/api/orders/{id}/estimate", orderId))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("order_empty"));
    }

    // BR-03: one open estimate per order.
    @Test
    void aSecondEstimateIsRefusedWhileOneIsOpen() throws Exception {
        var orderId = order(gagne.getId(), "REVIEWED");
        item(orderId, polo, "L", 30);
        as(SALES, post("/api/orders/{id}/estimate", orderId)).andExpect(status().isCreated());

        as(SALES, post("/api/orders/{id}/estimate", orderId))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("estimate_exists"));
        assertThat(estimates.count()).isOne();
    }

    @Test
    void anUnknownOrderOrAMissingEstimateIsNotFound() throws Exception {
        var orderId = order(gagne.getId(), "REVIEWED");

        as(SALES, post("/api/orders/{id}/estimate", orderId + 1000))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("order_not_found"));
        as(SALES, get("/api/orders/{id}/estimate", orderId + 1000))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("order_not_found"));
        as(SALES, get("/api/orders/{id}/estimate", orderId))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("estimate_not_found"));
    }

    @Test
    void otherRolesAndAnonymousCallsAreRefused() throws Exception {
        var orderId = order(gagne.getId(), "REVIEWED");
        item(orderId, polo, "L", 30);

        as("julie@gagne.test", post("/api/orders/{id}/estimate", orderId))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        as("julie@gagne.test", get("/api/orders/{id}/estimate", orderId)).andExpect(status().isForbidden());
        mvc.perform(post("/api/orders/{id}/estimate", orderId)).andExpect(status().isUnauthorized());
        assertThat(estimates.count()).isZero();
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

    private Long product(String name, String styleNumber, String basePrice, String discount, String size,
            String extraPrice) {
        var id = jdbc.queryForObject("""
                INSERT INTO product (name, style_number, category, base_price, image_data_url, embroidery_place,
                                     image_version, standard_discount)
                VALUES (?, ?, 'TOPS', ?::numeric, 'data:image/png;base64,AA==', 'FRONT_TOP_LEFT', 'v1', ?::numeric)
                RETURNING id""", Long.class, name, styleNumber, basePrice, discount);
        jdbc.update("INSERT INTO product_size (product_id, name, extra_price) VALUES (?, ?, ?::numeric)",
                id, size, extraPrice);
        return id;
    }

    private Long order(Long clientId, String status) {
        return jdbc.queryForObject("""
                INSERT INTO customer_order (client_id, status, created_by) VALUES (?, ?, ?) RETURNING id""",
                Long.class, clientId, status, salesId);
    }

    private void item(Long orderId, Long productId, String size, int quantity) {
        jdbc.update("INSERT INTO order_item (order_id, product_id, size, quantity) VALUES (?, ?, ?, ?)",
                orderId, productId, size, quantity);
    }
}
