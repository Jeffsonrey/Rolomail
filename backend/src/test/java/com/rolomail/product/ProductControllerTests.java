package com.rolomail.product;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.validation.beanvalidation.LocalValidatorFactoryBean;

class ProductControllerTests {

    private final ProductService service = mock(ProductService.class);
    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        LocalValidatorFactoryBean validator = new LocalValidatorFactoryBean();
        validator.afterPropertiesSet();
        mvc = MockMvcBuilders.standaloneSetup(new ProductController(service))
                .setControllerAdvice(new ProductExceptionHandler())
                .setValidator(validator)
                .build();
    }

    @Test
    void returnsProductsInTheCatalogAndLoadsOneById() throws Exception {
        ProductResponse product = response();
        when(service.findAll()).thenReturn(List.of(product));
        when(service.findById(1L)).thenReturn(product);

        mvc.perform(get("/api/products"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].styleNumber").value("PS-101"));
        mvc.perform(get("/api/products/1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Polo shirt"));
    }

    @Test
    void validatesRequiredProductFields() throws Exception {
        mvc.perform(post("/api/products")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.name").value("Name is required."))
                .andExpect(jsonPath("$.fieldErrors.styleNumber").value("Style number is required."))
                .andExpect(jsonPath("$.fieldErrors.category").value("Choose a category."))
                .andExpect(jsonPath("$.fieldErrors.basePrice").value("Enter a valid price."));
    }

    @Test
    void createsAndUpdatesAValidProduct() throws Exception {
        when(service.create(any(ProductRequest.class))).thenReturn(response());
        when(service.update(org.mockito.ArgumentMatchers.eq(1L), any(ProductRequest.class))).thenReturn(response());

        mvc.perform(post("/api/products")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validRequest()))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(1));
        mvc.perform(put("/api/products/1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validRequest()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.styleNumber").value("PS-101"));
    }

    @Test
    void reportsDuplicateStyleNumbersAsConflict() throws Exception {
        doThrow(new DuplicateStyleNumberException()).when(service).create(any(ProductRequest.class));

        mvc.perform(post("/api/products")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validRequest()))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("duplicate_style_number"));
    }

    private ProductResponse response() {
        return new ProductResponse(
                1L, "Polo shirt", "PS-101", "TOPS", new BigDecimal("24.00"),
                "data:image/png;base64,abc", "FRONT_TOP_LEFT");
    }

    private String validRequest() {
        return """
                {
                  "name": "Polo shirt",
                  "styleNumber": "PS-101",
                  "category": "TOPS",
                  "basePrice": 24.00,
                  "imageDataUrl": "data:image/png;base64,abc",
                  "embroideryPlace": "FRONT_TOP_LEFT"
                }
                """;
    }
}
