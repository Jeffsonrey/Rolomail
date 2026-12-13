package com.rolomail.product;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;

import java.math.BigDecimal;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.dao.DataIntegrityViolationException;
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
        when(service.findAll(false)).thenReturn(List.of(product));
        when(service.findById(1L, false)).thenReturn(product);
        when(service.search("Polo", "TOPS", true)).thenReturn(List.of(product));

        mvc.perform(get("/api/products"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].styleNumber").value("PS-101"))
                .andExpect(jsonPath("$[0].description").value("Soft cotton blend"))
                .andExpect(jsonPath("$[0].imageUrl").value("/api/products/1/image"))
                .andExpect(jsonPath("$[0].imageDataUrl").doesNotExist());
        mvc.perform(get("/api/products/search")
                        .queryParam("name", "Polo")
                        .queryParam("category", "TOPS")
                        .queryParam("active", "true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].basePrice").value(24.0))
                .andExpect(jsonPath("$[0].active").value(true))
                .andExpect(jsonPath("$[0].imageUrl").value("/api/products/1/image"))
                .andExpect(jsonPath("$[0].imageDataUrl").doesNotExist());
        mvc.perform(get("/api/products/1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Polo shirt"))
                .andExpect(jsonPath("$.description").value("Soft cotton blend"))
                .andExpect(jsonPath("$.imageUrl").value("/api/products/1/image"))
                .andExpect(jsonPath("$.imageDataUrl").doesNotExist());
    }

    @Test
    void servesTheImageAsCacheableBinaryContent() throws Exception {
        when(service.findImage(1L, false)).thenReturn(
                new ProductImage(new byte[] {1, 2, 3}, MediaType.IMAGE_PNG));

        mvc.perform(get("/api/products/1/image"))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.IMAGE_PNG))
                .andExpect(content().bytes(new byte[] {1, 2, 3}))
                .andExpect(header().string("Cache-Control", org.hamcrest.Matchers.containsString("private")));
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
                .andExpect(jsonPath("$.fieldErrors.basePrice").value("Enter a valid price."))
                .andExpect(jsonPath("$.fieldErrors.imageDataUrl").value("Choose an image."));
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

    @Test
    void returnsActiveProductsForClientQueriesAndChangesProductStatus() throws Exception {
        ProductResponse active = response();
        when(service.findAllActive()).thenReturn(List.of(active));
        when(service.setActive(1L, false)).thenReturn(new ProductResponse(
                1L, "Polo shirt", "PS-101", "TOPS", new BigDecimal("24.00"),
                "/api/products/1/image", "FRONT_TOP_LEFT", false));

        mvc.perform(get("/api/products/active"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].active").value(true))
                .andExpect(jsonPath("$[0].imageUrl").value("/api/products/1/image"))
                .andExpect(jsonPath("$[0].imageDataUrl").doesNotExist())
                .andExpect(jsonPath("$[0].sizes[0].standardClientPrice").value(21.6));
        mvc.perform(patch("/api/products/1/status")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"active\":false}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(false));
    }

    @Test
    void mapsTheDatabaseDuplicateConstraintToTheSameConflict() throws Exception {
        doThrow(new DataIntegrityViolationException(
                "insert failed", new RuntimeException("violates uq_product_style_number_ci")))
                .when(service).create(any(ProductRequest.class));

        mvc.perform(post("/api/products")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validRequest()))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("duplicate_style_number"));
    }

    @Test
    void acceptsBigFrontAndBigBackEmbroideryPlaces() throws Exception {
        when(service.create(any(ProductRequest.class))).thenReturn(response());

        mvc.perform(post("/api/products")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validRequest().replace("FRONT_TOP_LEFT", "BIG_FRONT")))
                .andExpect(status().isCreated());
        mvc.perform(post("/api/products")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validRequest().replace("FRONT_TOP_LEFT", "BIG_BACK")))
                .andExpect(status().isCreated());
    }

    @Test
    void rejectsUnsupportedImageData() throws Exception {
        String unsupportedImage = validRequest().replace(
                "data:image/png;base64,abc", "data:text/plain;base64,abc");

        mvc.perform(post("/api/products")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(unsupportedImage))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.imageDataUrl").value("Choose a supported image file."));
    }

    @Test
    void rejectsMalformedBase64ImageData() throws Exception {
        String malformedImage = validRequest().replace(
                "data:image/png;base64,abc", "data:image/png;base64,abcde");

        mvc.perform(post("/api/products")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(malformedImage))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.imageDataUrl").value("Choose a supported image file."));
    }

    @Test
    void rejectsMissingSizesAndInvalidVariantPricing() throws Exception {
        String missingSize = validRequest().replace(
                "\"sizes\": [{\"name\":\"M\",\"extraPrice\":0}],",
                "\"sizes\": [],");
        mvc.perform(post("/api/products")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(missingSize))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.sizes").value("Add at least one size."));

        String invalidRules = validRequest()
                .replace("\"standardDiscount\": 10", "\"standardDiscount\": 101")
                .replace("\"extraPrice\":0", "\"extraPrice\":-1");
        mvc.perform(post("/api/products")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(invalidRules))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.standardDiscount").value("Discount must be between 0 and 100."));

        String invalidExtraPrice = validRequest().replace("\"extraPrice\":0", "\"extraPrice\":-1");
        mvc.perform(post("/api/products")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(invalidExtraPrice))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors['sizes[0].extraPrice']")
                        .value("Price cannot be below 0."));
    }

    @Test
    void rejectsDiscountPrecisionAndInvalidProductNamesWithBadRequest() throws Exception {
        String excessiveDiscountPrecision = validRequest()
                .replace("\"standardDiscount\": 10", "\"standardDiscount\": 10.001");
        mvc.perform(post("/api/products")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(excessiveDiscountPrecision))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.standardDiscount")
                        .value("Discount must have no more than two decimal places."));

        String invalidName = validRequest().replace("Polo shirt", "Polo <shirt>");
        mvc.perform(post("/api/products")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(invalidName))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.name").value("Name contains invalid characters."));

        String emptySizeName = validRequest().replace(
                "\"name\":\"M\",\"extraPrice\":0", "\"name\":\" \",\"extraPrice\":0");
        mvc.perform(post("/api/products")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(emptySizeName))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors['sizes[0].name']").value("Enter a size."));
    }

    @Test
    void acceptsCommonProductNamePunctuation() throws Exception {
        String name = "Gildan® polo #2, 100%: \"winter\" – ™";
        String jsonName = name.replace("\"", "\\\"");
        String request = validRequest().replace(
                "\"name\": \"Polo shirt\"", "\"name\": \"" + jsonName + "\"");
        when(service.create(any(ProductRequest.class))).thenReturn(response());

        mvc.perform(post("/api/products")
                .contentType(MediaType.APPLICATION_JSON)
                .content(request))
                .andExpect(status().isCreated());
    }

    @Test
    void rejectsDescriptionLongerThanOneThousandCharacters() throws Exception {
        String request = validRequest().replace(
                "\"description\": \"Soft cotton blend\"",
                "\"description\": \"" + "x".repeat(1001) + "\"");

        mvc.perform(post("/api/products")
                .contentType(MediaType.APPLICATION_JSON)
                .content(request))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.description").value("Maximum 1000 characters."));
    }

    @Test
    void rejectsImageDataLargerThanOneMegabyte() throws Exception {
        String oversizedImage = validRequest().replace(
                "data:image/png;base64,abc",
                "data:image/png;base64," + "A".repeat(1_398_107));

        mvc.perform(post("/api/products")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(oversizedImage))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.imageDataUrl").value("Choose an image smaller than 1 MB."));
    }

    private ProductResponse response() {
        return new ProductResponse(
                1L, "Polo shirt", "PS-101", "TOPS", new BigDecimal("24.00"),
                "/api/products/1/image", "FRONT_TOP_LEFT",
                List.of(new ProductSizeResponse("M", BigDecimal.ZERO, new BigDecimal("21.60"))),
                List.of("Blue"), new BigDecimal("10.00"), true, "Soft cotton blend");
    }

    private String validRequest() {
        return """
                {
                  "name": "Polo shirt",
                  "description": "Soft cotton blend",
                  "styleNumber": "PS-101",
                  "category": "TOPS",
                  "basePrice": 24.00,
                  "imageDataUrl": "data:image/png;base64,abc",
                  "embroideryPlace": "FRONT_TOP_LEFT",
                  "sizes": [{"name":"M","extraPrice":0}],
                  "colours": ["Blue"],
                  "standardDiscount": 10
                }
                """;
    }
}
