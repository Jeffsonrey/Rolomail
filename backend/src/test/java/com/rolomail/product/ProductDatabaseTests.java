package com.rolomail.product;

import static org.hamcrest.Matchers.is;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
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
