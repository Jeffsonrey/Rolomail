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

    @Test
    void searchesByNameCategoryAndAvailability() throws Exception {
        mvc.perform(post("/api/products")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(productRequest("PS-101")))
                .andExpect(status().isCreated());

        Long id = products.findAll().getFirst().getId();
        mvc.perform(patch("/api/products/" + id + "/status")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"active\":false}"))
                .andExpect(status().isOk());

        mvc.perform(get("/api/products/search")
                        .param("name", "polo")
                        .param("category", "TOPS")
                        .param("active", "false"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].name", is("Polo shirt")))
                .andExpect(jsonPath("$[0].styleNumber", is("PS-101")))
                .andExpect(jsonPath("$[0].basePrice").value(24.0))
                .andExpect(jsonPath("$[0].active", is(false)));
        mvc.perform(get("/api/products/search"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].name", is("Polo shirt")));
        mvc.perform(get("/api/products/search").param("name", "does not exist"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", is(java.util.Collections.emptyList())));
        mvc.perform(get("/api/products/search")
                        .param("category", "BOTTOMS")
                        .param("active", "false"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", is(java.util.Collections.emptyList())));
    }

    @Test
    void treatsLikeWildcardsInSearchNamesLiterally() throws Exception {
        mvc.perform(post("/api/products")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(productRequest("PS-101")))
                .andExpect(status().isCreated());

        for (String search : java.util.List.of("%", "_", "\\")) {
            mvc.perform(get("/api/products/search").param("name", search))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$", is(java.util.Collections.emptyList())));
        }
    }

    @Test
    void persistsDifferentSizePricesAndCalculatesStandardClientPrices() throws Exception {
        mvc.perform(post("/api/products")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Polo shirt",
                                  "styleNumber": "PS-102",
                                  "category": "TOPS",
                                  "basePrice": 24.00,
                                  "imageDataUrl": "data:image/png;base64,abc",
                                  "embroideryPlace": "FRONT_TOP_LEFT",
                                  "sizes": [
                                    {"name":"M","extraPrice":0},
                                    {"name":"XL","extraPrice":4}
                                  ],
                                  "colours": ["Blue"],
                                  "standardDiscount": 10
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.sizes[?(@.name == 'M')].extraPrice")
                        .value(org.hamcrest.Matchers.contains(0)))
                .andExpect(jsonPath("$.sizes[?(@.name == 'XL')].extraPrice")
                        .value(org.hamcrest.Matchers.contains(4)))
                .andExpect(jsonPath("$.sizes[?(@.name == 'XL')].standardClientPrice")
                        .value(org.hamcrest.Matchers.contains(25.2)));

        mvc.perform(get("/api/products/active"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].sizes[?(@.name == 'XL')].standardClientPrice")
                        .value(org.hamcrest.Matchers.contains(25.2)));
    }

    @Test
    void persistsAndReturnsProductDescription() throws Exception {
        mvc.perform(post("/api/products")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(productRequest("PS-104").replace(
                                "\"name\": \"Polo shirt\",",
                                "\"name\": \"Polo shirt\",\n  \"description\": \"Soft cotton blend\",")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.description").value("Soft cotton blend"));

        Long id = products.findAll().getFirst().getId();
        mvc.perform(get("/api/products/" + id))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.description").value("Soft cotton blend"));

        mvc.perform(post("/api/products")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(productRequest("PS-105").replace(
                                "\"name\": \"Polo shirt\",",
                                "\"name\": \"Polo shirt\",\n  \"description\": \"   \",")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.description").value(org.hamcrest.Matchers.nullValue()));

        Long blankDescriptionId = products.findAll().stream()
                .filter(product -> product.getStyleNumber().equals("PS-105"))
                .findFirst()
                .orElseThrow()
                .getId();
        mvc.perform(get("/api/products/" + blankDescriptionId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.description").value(org.hamcrest.Matchers.nullValue()));
    }

    @Test
    void persistsBigEmbroideryPlacesAndCustomSizesAgainstPostgres() throws Exception {
        mvc.perform(post("/api/products")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Baseball cap",
                                  "styleNumber": "CAP-DB-101",
                                  "category": "ACCESSORIES",
                                  "basePrice": 24.00,
                                  "imageDataUrl": "data:image/png;base64,abc",
                                  "embroideryPlace": "BIG_FRONT",
                                  "sizes": [{"name":"One size","extraPrice":0}],
                                  "colours": ["Black"],
                                  "standardDiscount": 10
                                }
                                """))
                .andExpect(status().isCreated());

        Long capId = products.findAll().stream()
                .filter(product -> product.getStyleNumber().equals("CAP-DB-101"))
                .findFirst()
                .orElseThrow()
                .getId();
        mvc.perform(get("/api/products/" + capId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.embroideryPlace", is("BIG_FRONT")))
                .andExpect(jsonPath("$.sizes[*].name")
                        .value(org.hamcrest.Matchers.contains("One size")));

        mvc.perform(post("/api/products")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Work boot",
                                  "styleNumber": "BOOT-DB-101",
                                  "category": "FOOTWEAR",
                                  "basePrice": 120.00,
                                  "imageDataUrl": "data:image/png;base64,abc",
                                  "embroideryPlace": "BIG_BACK",
                                  "sizes": [{"name":"10","extraPrice":0}],
                                  "colours": ["Black"],
                                  "standardDiscount": 0
                                }
                                """))
                .andExpect(status().isCreated());

        Long bootId = products.findAll().stream()
                .filter(product -> product.getStyleNumber().equals("BOOT-DB-101"))
                .findFirst()
                .orElseThrow()
                .getId();
        mvc.perform(get("/api/products/" + bootId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.embroideryPlace", is("BIG_BACK")))
                .andExpect(jsonPath("$.sizes[*].name")
                        .value(org.hamcrest.Matchers.contains("10")));
    }

    @Test
    void returnsSizesInStandardOrderAndTrimsDuplicateColoursAfterDatabaseRoundTrip() throws Exception {
        mvc.perform(post("/api/products")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Polo shirt",
                                  "styleNumber": "PS-103",
                                  "category": "TOPS",
                                  "basePrice": 24.00,
                                  "imageDataUrl": "data:image/png;base64,abc",
                                  "embroideryPlace": "FRONT_TOP_LEFT",
                                  "sizes": [
                                    {"name":"L","extraPrice":0},
                                    {"name":"S","extraPrice":0},
                                    {"name":"M","extraPrice":0}
                                  ],
                                  "colours": ["Blue ", "Red", "Blue"],
                                  "standardDiscount": 0
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.sizes[*].name")
                        .value(org.hamcrest.Matchers.contains("S", "M", "L")))
                .andExpect(jsonPath("$.colours")
                        .value(org.hamcrest.Matchers.contains("Blue", "Red")));

        Long id = products.findAll().getFirst().getId();
        mvc.perform(get("/api/products/" + id))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sizes[*].name")
                        .value(org.hamcrest.Matchers.contains("S", "M", "L")))
                .andExpect(jsonPath("$.colours")
                        .value(org.hamcrest.Matchers.contains("Blue", "Red")));
    }

    private String productRequest(String styleNumber) {
        return """
                {
                  "name": "Polo shirt",
                  "styleNumber": "%s",
                  "category": "TOPS",
                  "basePrice": 24.00,
                  "imageDataUrl": "data:image/png;base64,abc",
                  "embroideryPlace": "FRONT_TOP_LEFT",
                  "sizes": [{"name":"M","extraPrice":0}],
                  "colours": ["Blue"],
                  "standardDiscount": 10
                }
                """.formatted(styleNumber);
    }
}
