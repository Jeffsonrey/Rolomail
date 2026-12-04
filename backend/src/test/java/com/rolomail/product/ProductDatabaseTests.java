package com.rolomail.product;

import static org.hamcrest.Matchers.is;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.rolomail.TestcontainersConfiguration;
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
@Import(TestcontainersConfiguration.class)
class ProductDatabaseTests {

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private ProductRepository products;

    private MockMvc mvc;

    @BeforeEach
    void clearProducts() {
        mvc = MockMvcBuilders.webAppContextSetup(context).build();
        products.deleteAllInBatch();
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
                  "embroideryPlace": "FRONT_TOP_LEFT",
                  "sizes": [{"name":"M","extraPrice":0}],
                  "colours": ["Blue"],
                  "standardDiscount": 10
                }
                """.formatted(styleNumber);
    }
}
