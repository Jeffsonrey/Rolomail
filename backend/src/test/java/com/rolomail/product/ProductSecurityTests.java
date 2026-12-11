package com.rolomail.product;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;

import com.jayway.jsonpath.JsonPath;
import com.rolomail.TestcontainersConfiguration;
import com.rolomail.account.AppUser;
import com.rolomail.account.AppUserRepository;
import com.rolomail.account.Role;
import com.rolomail.account.TestTokens;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.RequestBuilder;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

/**
 * Who may call the product endpoints (System Document, Product Controller), with real tokens and the real
 * security chain: business clients and sales representatives read the catalog, only sales representatives
 * change it, other roles get 403 and a request without a token 401.
 */
@SpringBootTest
@Import({TestcontainersConfiguration.class, TestTokens.class})
class ProductSecurityTests {

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private AppUserRepository users;

    @Autowired
    private ProductRepository products;

    @Autowired
    private TestTokens tokens;

    private MockMvc mvc;
    private Long productId;

    @BeforeEach
    void setUp() throws Exception {
        users.deleteAll();
        products.deleteAllInBatch();
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();

        var created = mvc.perform(as(Role.SALES_REPRESENTATIVE, post("/api/products").content(product("PS-100"))))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        productId = ((Number) JsonPath.read(created, "$.id")).longValue();
    }

    @ParameterizedTest
    @EnumSource(value = Role.class, names = {"BUSINESS_CLIENT", "SALES_REPRESENTATIVE"})
    void businessClientAndSalesRepresentativeReadTheCatalog(Role role) throws Exception {
        for (var read : catalogReads()) {
            mvc.perform(as(role, read)).andExpect(status().isOk());
        }
    }

    @ParameterizedTest
    @EnumSource(value = Role.class, names = {"EMBROIDERY_EMPLOYEE", "ADMINISTRATOR"})
    void otherRolesGetForbiddenOnTheCatalog(Role role) throws Exception {
        for (var read : catalogReads()) {
            mvc.perform(as(role, read))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        }
    }

    @Test
    void salesRepresentativeCanSearchTheCatalog() throws Exception {
        mvc.perform(as(Role.SALES_REPRESENTATIVE, get("/api/products/search")))
                .andExpect(status().isOk());
    }

    @Test
    void hidesInactiveProductsFromBusinessClientsAndServesImagesByAddress() throws Exception {
        mvc.perform(as(Role.SALES_REPRESENTATIVE, patch("/api/products/" + productId + "/status")
                        .content("{\"active\":false}")))
                .andExpect(status().isOk());

        mvc.perform(as(Role.BUSINESS_CLIENT, get("/api/products")))
                .andExpect(status().isOk())
                .andExpect(content().json("[]"));
        mvc.perform(as(Role.BUSINESS_CLIENT, get("/api/products/active")))
                .andExpect(status().isOk())
                .andExpect(content().json("[]"));
        mvc.perform(as(Role.BUSINESS_CLIENT, get("/api/products/" + productId)))
                .andExpect(status().isNotFound());
        mvc.perform(as(Role.BUSINESS_CLIENT, get("/api/products/" + productId + "/image")))
                .andExpect(status().isNotFound());

        mvc.perform(as(Role.SALES_REPRESENTATIVE, get("/api/products")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].active").value(false))
                .andExpect(jsonPath("$[0].imageUrl")
                        .value(org.hamcrest.Matchers.startsWith("/api/products/" + productId + "/image?v=")))
                .andExpect(jsonPath("$[0].imageDataUrl").doesNotExist());
        mvc.perform(as(Role.SALES_REPRESENTATIVE, get("/api/products/" + productId)))
                .andExpect(status().isOk());
        mvc.perform(as(Role.SALES_REPRESENTATIVE, get("/api/products/" + productId + "/image?v=test")))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.IMAGE_PNG))
                .andExpect(header().string("Cache-Control", org.hamcrest.Matchers.containsString("private")));
    }

    @ParameterizedTest
    @EnumSource(value = Role.class, names = "SALES_REPRESENTATIVE", mode = EnumSource.Mode.EXCLUDE)
    void otherRolesCannotSearchTheCatalog(Role role) throws Exception {
        mvc.perform(as(role, get("/api/products/search")))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
    }

    @Test
    void salesRepresentativeCreatesUpdatesAndChangesTheStatus() throws Exception {
        mvc.perform(as(Role.SALES_REPRESENTATIVE, post("/api/products").content(product("PS-101"))))
                .andExpect(status().isCreated());
        mvc.perform(as(Role.SALES_REPRESENTATIVE, put("/api/products/" + productId).content(product("PS-100B"))))
                .andExpect(status().isOk());
        mvc.perform(as(Role.SALES_REPRESENTATIVE, patch("/api/products/" + productId + "/status")
                        .content("{\"active\":false}")))
                .andExpect(status().isOk());

        assertThat(products.findAll()).hasSize(2);
    }

    @ParameterizedTest
    @EnumSource(value = Role.class, names = "SALES_REPRESENTATIVE", mode = EnumSource.Mode.EXCLUDE)
    void otherRolesCannotChangeProducts(Role role) throws Exception {
        for (var change : changes()) {
            mvc.perform(as(role, change))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        }

        var product = products.findById(productId).orElseThrow();
        assertThat(products.findAll()).hasSize(1);
        assertThat(product.getStyleNumber()).isEqualTo("PS-100");
        assertThat(product.isActive()).isTrue();
    }

    @Test
    void requestsWithoutTokenGet401() throws Exception {
        for (var request : allEndpoints()) {
            mvc.perform(request).andExpect(status().isUnauthorized());
        }
    }

    private List<MockHttpServletRequestBuilder> catalogReads() {
        return List.of(get("/api/products"), get("/api/products/active"), get("/api/products/" + productId));
    }

    private List<MockHttpServletRequestBuilder> changes() {
        return List.of(
                post("/api/products").content(product("PS-102")),
                put("/api/products/" + productId).content(product("PS-999")),
                patch("/api/products/" + productId + "/status").content("{\"active\":false}"));
    }

    private List<RequestBuilder> allEndpoints() {
        var all = new java.util.ArrayList<RequestBuilder>();
        all.addAll(catalogReads());
        all.add(get("/api/products/search"));
        all.add(get("/api/products/" + productId + "/image"));
        changes().forEach(change -> all.add(change.contentType(MediaType.APPLICATION_JSON)));
        return all;
    }

    /** The request sent by a signed-in, active account of this role. */
    private MockHttpServletRequestBuilder as(Role role, MockHttpServletRequestBuilder request) {
        var email = role.name().toLowerCase() + "@rolomail.test";
        if (users.findByEmailIgnoreCase(email).isEmpty()) {
            users.save(new AppUser("Test " + role, email, role, true));
        }
        return request
                .header("Authorization", "Bearer " + tokens.issue("auth0|" + role.name().toLowerCase(), email))
                .contentType(MediaType.APPLICATION_JSON);
    }

    private static String product(String styleNumber) {
        return """
                {
                  "name": "Polo shirt",
                  "styleNumber": "%s",
                  "category": "TOPS",
                  "basePrice": 24.00,
                  "imageDataUrl": "data:image/png;base64,abc",
                  "embroideryPlace": "FRONT_TOP_LEFT",
                  "sizes": [{"name": "M", "extraPrice": 0}],
                  "colours": ["Blue"],
                  "standardDiscount": 0
                }
                """.formatted(styleNumber);
    }
}
