package com.rolomail.order;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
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
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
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

/** ROL-29 acceptance criteria (place the order) against the real security chain and PostgreSQL. */
@SpringBootTest
@Import({TestcontainersConfiguration.class, TestTokens.class})
class OrderPlaceApiTests {

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private AppUserRepository users;

    @Autowired
    private ClientRepository clients;

    @Autowired
    private OrderRepository orders;

    @Autowired
    private OrderNumbers numbers;

    @Autowired
    private TestTokens tokens;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private PlatformTransactionManager transactions;

    private final JsonMapper json = JsonMapper.builder().build();

    private MockMvc mvc;
    private Long polo;
    private Long store;
    private int year;

    @BeforeEach
    void setUp() {
        cleanUp();
        var abc = company("ABC Construction", "contact@abc.test");
        var xyz = company("XYZ Transport", "contact@xyz.test");
        users.save(new AppUser("Julie Tremblay", "julie@abc.test", Role.BUSINESS_CLIENT, true, abc.getId()));
        users.save(new AppUser("Nora Diaz", "nora@xyz.test", Role.BUSINESS_CLIENT, true, xyz.getId()));
        users.save(new AppUser("Paul Bouchard", "paul@nowhere.test", Role.BUSINESS_CLIENT, true));
        users.save(new AppUser("Marc Tremblay", "marc@rolomail.test", Role.SALES_REPRESENTATIVE, true));
        polo = jdbc.queryForObject("""
                INSERT INTO product (name, style_number, category, base_price, image_data_url, embroidery_place,
                                     image_version, active)
                VALUES ('Polo shirt', 'PO-POLO', 'TOPS', 24.00, 'data:image/png;base64,AA==', 'FRONT_TOP_LEFT', 'v1', true)
                RETURNING id""", Long.class);
        jdbc.update("INSERT INTO product_size (product_id, name, extra_price) VALUES (?, 'L', 0)", polo);
        store = jdbc.queryForObject("SELECT min(id) FROM store WHERE active", Long.class);
        year = Instant.now().atZone(OrderNumbers.FRANCHISE_ZONE).getYear();
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }

    @AfterEach
    void cleanUp() {
        orders.deleteAll();
        users.deleteAll();
        clients.deleteAll();
        jdbc.update("DELETE FROM product WHERE style_number LIKE 'PO-%'");
        jdbc.update("DELETE FROM order_number_counter");
    }

    // Criteria 1 and 3: the draft becomes SUBMITTED with a number like ORD-2026-001 and its submission date.
    @Test
    void aDraftWithAnItemAndAStoreIsSubmittedWithItsNumber() throws Exception {
        var id = readyDraft("julie@abc.test");
        var before = Instant.now().minusSeconds(5);

        place("julie@abc.test", id)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(id))
                .andExpect(jsonPath("$.status").value("SUBMITTED"))
                .andExpect(jsonPath("$.orderNumber").value("ORD-%d-001".formatted(year)))
                .andExpect(jsonPath("$.submittedAt").isNotEmpty());

        var saved = jdbc.queryForMap("SELECT status, order_number, submitted_at FROM customer_order WHERE id = ?", id);
        assertThat(saved).containsEntry("status", "SUBMITTED").containsEntry("order_number", "ORD-%d-001".formatted(year));
        assertThat(((Timestamp) saved.get("submitted_at")).toInstant()).isAfter(before);
        as("julie@abc.test", get("/api/orders/{id}", id))
                .andExpect(jsonPath("$.orderNumber").value("ORD-%d-001".formatted(year)));
        // The placed order is no longer the draft the needs sheet reopens.
        as("julie@abc.test", get("/api/orders/drafts/current")).andExpect(status().isNotFound());
    }

    // BR-17: each placed order gets the next number of the year.
    @Test
    void theNextOrderGetsTheNextNumber() throws Exception {
        place("julie@abc.test", readyDraft("julie@abc.test"))
                .andExpect(jsonPath("$.orderNumber").value("ORD-%d-001".formatted(year)));
        place("nora@xyz.test", readyDraft("nora@xyz.test"))
                .andExpect(jsonPath("$.orderNumber").value("ORD-%d-002".formatted(year)));
    }

    // Criterion 2 (BR-01): a draft without items is refused and stays a draft.
    @Test
    void aDraftWithoutItemsIsRefused() throws Exception {
        var id = createDraft("julie@abc.test");
        chooseStore("julie@abc.test", id, store).andExpect(status().isOk());

        place("julie@abc.test", id)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("order_empty"))
                .andExpect(jsonPath("$.fieldErrors.items").value("required"));
        assertThat(statusOf(id)).isEqualTo("DRAFT");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM order_number_counter", Integer.class)).isZero();
    }

    // BR-19: a draft without a pick-up store is refused with its own message.
    @Test
    void aDraftWithoutAStoreIsRefused() throws Exception {
        var id = createDraft("julie@abc.test");
        addItem("julie@abc.test", id).andExpect(status().isCreated());

        place("julie@abc.test", id)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("store_required"));
        assertThat(statusOf(id)).isEqualTo("DRAFT");
    }

    // Placing twice gives a clear error and keeps the first number.
    @Test
    void placingTwiceIsRefusedAndKeepsTheNumber() throws Exception {
        var id = readyDraft("julie@abc.test");
        place("julie@abc.test", id).andExpect(status().isOk());

        place("julie@abc.test", id)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("order_already_placed"))
                .andExpect(jsonPath("$.fieldErrors.orderNumber").value("ORD-%d-001".formatted(year)));
        assertThat(numberOf(id)).isEqualTo("ORD-%d-001".formatted(year));
    }

    // An order further along (here REVIEWED, older than numbers) is refused the same way.
    @Test
    void anOrderAlreadyReviewedIsRefused() throws Exception {
        var id = readyDraft("julie@abc.test");
        jdbc.update("UPDATE customer_order SET status = 'REVIEWED' WHERE id = ?", id);

        place("julie@abc.test", id)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("order_already_placed"))
                .andExpect(jsonPath("$.fieldErrors.orderNumber").doesNotExist());
    }

    // Criterion 1: a submitted order cannot be edited, through any edit endpoint.
    @Test
    void aSubmittedOrderCannotBeEdited() throws Exception {
        var id = readyDraft("julie@abc.test");
        place("julie@abc.test", id).andExpect(status().isOk());
        var otherStore = jdbc.queryForObject("SELECT max(id) FROM store WHERE active", Long.class);

        addItem("julie@abc.test", id)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("order_not_draft"));
        chooseStore("julie@abc.test", id, otherStore)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("order_not_draft"));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM order_item WHERE order_id = ?", Integer.class, id))
                .isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT pick_up_store_id FROM customer_order WHERE id = ?", Long.class, id))
                .isEqualTo(store);
    }

    // ROL-29 review: a change that arrives while the order is being placed waits for it, then is refused.
    @Test
    void aChangeMadeWhileTheOrderIsPlacedWaitsAndIsRefused() throws Exception {
        var id = readyDraft("julie@abc.test");
        var locked = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        try (var pool = Executors.newFixedThreadPool(2)) {
            // Stands for place(): holds the order row, then submits it.
            var placing = pool.submit(() -> new TransactionTemplate(transactions).executeWithoutResult(status -> {
                jdbc.queryForObject("SELECT id FROM customer_order WHERE id = ? FOR UPDATE", Long.class, id);
                locked.countDown();
                await(release);
                jdbc.update("UPDATE customer_order SET status = 'SUBMITTED', order_number = 'ORD-2026-999' WHERE id = ?",
                        id);
            }));
            assertThat(locked.await(10, TimeUnit.SECONDS)).isTrue();

            var adding = pool.submit(() -> addItem("julie@abc.test", id).andReturn().getResponse());
            Thread.sleep(300);
            assertThat(adding.isDone()).as("adding an item waits for the order lock").isFalse();
            release.countDown();
            placing.get(10, TimeUnit.SECONDS);

            var answer = adding.get(10, TimeUnit.SECONDS);
            assertThat(answer.getStatus()).isEqualTo(409);
            assertThat(answer.getContentAsString()).contains("order_not_draft");
        }
        assertThat(jdbc.queryForObject("SELECT count(*) FROM order_item WHERE order_id = ?", Integer.class, id))
                .isEqualTo(1);
    }

    private static void await(CountDownLatch latch) {
        try {
            latch.await(10, TimeUnit.SECONDS);
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
        }
    }

    // Only the company that owns the draft places it; other roles and anonymous calls are refused.
    @Test
    void onlyTheOwnerCompanyCanPlaceTheDraft() throws Exception {
        var id = readyDraft("julie@abc.test");

        place("nora@xyz.test", id)
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("order_not_found"));
        place("paul@nowhere.test", id)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("company_required"));
        place("marc@rolomail.test", id).andExpect(status().isForbidden());
        mvc.perform(post("/api/orders/{id}/place", id)).andExpect(status().isUnauthorized());
        place("julie@abc.test", id + 1000).andExpect(status().isNotFound());
        assertThat(statusOf(id)).isEqualTo("DRAFT");
    }

    // The same draft placed twice at the same time: one number, one success, one clear refusal.
    @Test
    void theSameDraftPlacedTwiceAtTheSameTimeGetsOneNumber() throws Exception {
        var id = readyDraft("julie@abc.test");
        var start = new CountDownLatch(1);
        Callable<Integer> placeIt = () -> {
            start.await();
            return place("julie@abc.test", id).andReturn().getResponse().getStatus();
        };
        try (var pool = Executors.newFixedThreadPool(2)) {
            var first = pool.submit(placeIt);
            var second = pool.submit(placeIt);
            start.countDown();

            assertThat(new int[] {first.get(), second.get()}).containsExactlyInAnyOrder(200, 409);
        }
        assertThat(numberOf(id)).isEqualTo("ORD-%d-001".formatted(year));
    }

    // Numbers taken at the same time are all different (no max()+1 in code).
    @Test
    void numbersTakenAtTheSameTimeAreUnique() throws Exception {
        var start = new CountDownLatch(1);
        var calls = new ArrayList<Callable<String>>();
        for (int i = 0; i < 8; i++) {
            calls.add(() -> {
                start.await();
                return numbers.next(Instant.now());
            });
        }
        try (var pool = Executors.newFixedThreadPool(8)) {
            var futures = calls.stream().map(pool::submit).toList();
            start.countDown();
            var taken = new ArrayList<String>();
            for (var future : futures) {
                taken.add(future.get());
            }
            assertThat(taken).doesNotHaveDuplicates().hasSize(8)
                    .allMatch(number -> number.matches("ORD-%d-00[1-8]".formatted(year)));
        }
    }

    @Test
    void theSequenceHasAtLeastThreeDigitsAndStartsAgainEachYear() {
        jdbc.update("INSERT INTO order_number_counter (year, last_number) VALUES (2025, 1234)");

        assertThat(numbers.next(Instant.parse("2025-07-01T12:00:00Z"))).isEqualTo("ORD-2025-1235");
        // Dec 31 at 23:30 in Longueuil is already the next year in UTC; the franchise's year counts.
        assertThat(numbers.next(Instant.parse("2026-01-01T04:30:00Z"))).isEqualTo("ORD-2025-1236");
        assertThat(numbers.next(Instant.parse("2027-01-01T12:00:00Z"))).isEqualTo("ORD-2027-001");
    }

    private String statusOf(long id) {
        return jdbc.queryForObject("SELECT status FROM customer_order WHERE id = ?", String.class, id);
    }

    private String numberOf(long id) {
        return jdbc.queryForObject("SELECT order_number FROM customer_order WHERE id = ?", String.class, id);
    }

    private long readyDraft(String email) throws Exception {
        var id = createDraft(email);
        addItem(email, id).andExpect(status().isCreated());
        chooseStore(email, id, store).andExpect(status().isOk());
        return id;
    }

    private ResultActions place(String email, long orderId) throws Exception {
        return as(email, post("/api/orders/{id}/place", orderId));
    }

    private ResultActions addItem(String email, long orderId) throws Exception {
        return as(email, post("/api/orders/{id}/items", orderId).contentType("application/json")
                .content("{\"productId\": %d, \"size\": \"L\", \"quantity\": 15}".formatted(polo)));
    }

    private ResultActions chooseStore(String email, long orderId, long storeId) throws Exception {
        return as(email, put("/api/orders/{id}/pick-up-store", orderId).contentType("application/json")
                .content("{\"storeId\": %d}".formatted(storeId)));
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

    private Client company(String name, String email) {
        return clients.save(new Client(name, "Contact", null, null,
                new ContactInformation(email, "450-555-0100", "1 rue Principale", "Longueuil", "QC", "J4K 1A1",
                        null, null)));
    }
}
