package com.rolomail.product;

import static org.hamcrest.Matchers.is;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.rolomail.TestcontainersConfiguration;
import com.rolomail.account.AppUser;
import com.rolomail.account.AppUserRepository;
import com.rolomail.account.Role;
import com.rolomail.account.TestTokens;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

@SpringBootTest
@Import({TestcontainersConfiguration.class, TestTokens.class})
class ProductDatabaseTests {

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private ProductRepository products;

    @Autowired
    private AppUserRepository users;

    @Autowired
    private TestTokens tokens;

    private MockMvc mvc;

    @BeforeEach
    void clearProducts() {
        products.deleteAllInBatch();
        // The product endpoints are for sales representatives (ROL-12): every request here is sent by one.
        users.deleteAll();
        users.save(new AppUser("Test sales", "sales@rolomail.test", Role.SALES_REPRESENTATIVE, true));
        var token = tokens.issue("auth0|sales", "sales@rolomail.test");
        mvc = MockMvcBuilders.webAppContextSetup(context)
                .apply(springSecurity())
                .defaultRequest(get("/").header("Authorization", "Bearer " + token))
                .build();
    }

    @Test
    void returnsConflictForCaseInsensitiveDuplicateStyleNumbersAgainstPostgres() throws Exception {
        mvc.perform(post("/api/products")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(productRequest("PS-101")))
                .andExpect(status().isCreated());

        mvc.perform(post("/api/products")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(productRequest("ps-101")))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code", is("duplicate_style_number")));
    }

    @Test
    void hidesInactiveProductsFromActiveClientQueries() throws Exception {
        mvc.perform(post("/api/products")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(productRequest("PS-101")))
                .andExpect(status().isCreated());

        Long id = products.findAll().getFirst().getId();
        mvc.perform(patch("/api/products/" + id + "/status")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"active\":false}"))
                .andExpect(status().isOk());

        mvc.perform(get("/api/products"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].active", is(false)));
        mvc.perform(get("/api/products/active"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", is(java.util.Collections.emptyList())));
    }

    private String productRequest(String styleNumber) {
        return """
                {
                  "name": "Polo shirt",
                  "styleNumber": "%s",
                  "category": "TOPS",
                  "basePrice": 24.00,
                  "imageDataUrl": "data:image/png;base64,abc",
                  "embroideryPlace": "FRONT_TOP_LEFT"
                }
                """.formatted(styleNumber);
    }
}
