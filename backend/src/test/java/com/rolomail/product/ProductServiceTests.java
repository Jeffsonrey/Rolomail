package com.rolomail.product;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mock;
import org.mockito.MockitoAnnotations;

class ProductServiceTests {

    @Mock
    private ProductRepository products;

    private ProductService service;

    @BeforeEach
    void setUp() {
        MockitoAnnotations.openMocks(this);
        service = new ProductService(products);
    }

    @Test
    void createsProductAfterCheckingTheStyleNumber() {
        ProductRequest request = request("PS-101");
        when(products.existsByStyleNumberIgnoreCase("PS-101")).thenReturn(false);
        when(products.save(org.mockito.ArgumentMatchers.any(Product.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        ProductResponse response = service.create(request);

        assertThat(response.name()).isEqualTo("Polo shirt");
        assertThat(response.styleNumber()).isEqualTo("PS-101");
        verify(products).existsByStyleNumberIgnoreCase("PS-101");
    }

    @Test
    void rejectsDuplicateStyleNumbersWithoutSaving() {
        when(products.existsByStyleNumberIgnoreCase("PS-101")).thenReturn(true);

        assertThatThrownBy(() -> service.create(request("PS-101")))
                .isInstanceOf(DuplicateStyleNumberException.class);
        org.mockito.Mockito.verify(products, org.mockito.Mockito.never())
                .save(org.mockito.ArgumentMatchers.any(Product.class));
    }

    @Test
    void updatesProductAndAllowsItsExistingStyleNumber() {
        Product product = new Product(request("PS-101"));
        when(products.findById(3L)).thenReturn(Optional.of(product));
        when(products.existsByStyleNumberIgnoreCaseAndIdNot("PS-101", 3L)).thenReturn(false);
        when(products.save(product)).thenReturn(product);

        ProductRequest variantRequest = new ProductRequest(
                "Polo shirt", "PS-101", "TOPS", new BigDecimal("24.00"),
                "data:image/png;base64,abc", "FRONT_TOP_LEFT",
                List.of(new ProductRequest.SizeVariantRequest("XL", new BigDecimal("4.00"))),
                List.of("Blue", "Red"), new BigDecimal("15.00"));

        ProductResponse response = service.update(3L, variantRequest);

        assertThat(response.name()).isEqualTo("Polo shirt");
        assertThat(response.sizes()).containsExactly(
                new ProductSizeResponse("XL", new BigDecimal("4.00"), new BigDecimal("23.80")));
        assertThat(response.colours()).containsExactly("Blue", "Red");
        assertThat(response.standardDiscount()).isEqualByComparingTo("15.00");
        verify(products).existsByStyleNumberIgnoreCaseAndIdNot("PS-101", 3L);
    }

    @Test
    void preservesAnExistingImageWhenAnUpdateDoesNotIncludeOne() {
        Product product = new Product(request("PS-101"));
        when(products.findById(3L)).thenReturn(Optional.of(product));
        when(products.existsByStyleNumberIgnoreCaseAndIdNot("PS-101", 3L)).thenReturn(false);
        when(products.save(product)).thenReturn(product);
        ProductRequest withoutImage = new ProductRequest(
                "Updated polo", "PS-101", "TOPS", new BigDecimal("24.00"),
                null, "FRONT_TOP_LEFT",
                List.of(new ProductRequest.SizeVariantRequest("M", BigDecimal.ZERO)),
                List.of("Blue"), BigDecimal.ZERO);

        service.update(3L, withoutImage);

        assertThat(product.getImageDataUrl()).isEqualTo("data:image/png;base64,abc");
    }

    @Test
    void changesTheImageUrlWhenAnImageIsReplaced() {
        Product product = new Product(request("PS-101"));
        String oldImageUrl = ProductResponse.from(product).imageUrl();
        product.updateFrom(new ProductRequest(
                "Polo shirt", "PS-101", "TOPS", new BigDecimal("24.00"),
                "data:image/png;base64,def", "FRONT_TOP_LEFT"));

        assertThat(ProductResponse.from(product).imageUrl()).isNotEqualTo(oldImageUrl);
    }

    @Test
    void returnsUnprocessableEntityForMalformedStoredImageData() {
        Product product = new Product(request("PS-101"));
        product.updateFrom(new ProductRequest(
                "Polo shirt", "PS-101", "TOPS", new BigDecimal("24.00"),
                "data:image/png;base64,abcde", "FRONT_TOP_LEFT"));
        when(products.findById(3L)).thenReturn(Optional.of(product));

        assertThatThrownBy(() -> service.findImage(3L, false))
                .isInstanceOf(org.springframework.web.server.ResponseStatusException.class)
                .hasMessageContaining("422 UNPROCESSABLE_ENTITY");
    }

    @Test
    void listsProductsByNameAndFindsAProductById() {
        Product product = new Product(request("PS-101"));
        when(products.findActiveCatalogByOrderByNameAsc()).thenReturn(List.of(catalogProduct(true)));
        when(products.findCatalogSizes(List.of(3L)))
                .thenReturn(List.of(new ProductCatalogSize(3L, "M", BigDecimal.ZERO)));
        when(products.findCatalogColours(List.of(3L)))
                .thenReturn(List.of(new ProductCatalogColour(3L, "Blue")));
        when(products.findById(3L)).thenReturn(Optional.of(product));

        assertThat(service.findAll(false)).hasSize(1);
        assertThat(service.findAll(false).get(0).imageUrl()).isEqualTo("/api/products/3/image?v=version");
        assertThat(service.findById(3L, false).styleNumber()).isEqualTo("PS-101");
    }

    @Test
    void searchesProductsByNameCategoryAndAvailability() {
        when(products.searchCatalog("polo", "TOPS", true)).thenReturn(List.of(catalogProduct(true)));

        assertThat(service.search(" polo ", "TOPS", true))
                .extracting(ProductResponse::styleNumber)
                .containsExactly("PS-101");
        verify(products).searchCatalog("polo", "TOPS", true);
    }

    @Test
    void escapesLikeWildcardsInSearchNames() {
        when(products.searchCatalog("polo\\%\\_\\\\", "", null)).thenReturn(List.of());

        assertThat(service.search("polo%_\\", "", null)).isEmpty();

        verify(products).searchCatalog("polo\\%\\_\\\\", "", null);
    }

    @Test
    void treatsBlankSearchFieldsAsUnfiltered() {
        when(products.searchCatalog("", "", null)).thenReturn(List.of());

        assertThat(service.search("  ", "", null)).isEmpty();
        verify(products).searchCatalog("", "", null);
    }

    @Test
    void returnsNotFoundForAnUnknownProduct() {
        when(products.findById(404L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.findById(404L, false))
                .isInstanceOf(org.springframework.web.server.ResponseStatusException.class)
                .hasMessageContaining("404 NOT_FOUND");
    }

    @Test
    void hidesInactiveProductsFromClientsButAllowsSalesRepresentativesAndLoadsImages() {
        Product product = new Product(request("PS-101"));
        product.setActive(false);
        when(products.findById(3L)).thenReturn(Optional.of(product));
        when(products.findCatalogByOrderByNameAsc()).thenReturn(List.of(catalogProduct(false)));

        assertThatThrownBy(() -> service.findById(3L, false))
                .isInstanceOf(org.springframework.web.server.ResponseStatusException.class)
                .hasMessageContaining("404 NOT_FOUND");
        assertThatThrownBy(() -> service.findImage(3L, false))
                .isInstanceOf(org.springframework.web.server.ResponseStatusException.class)
                .hasMessageContaining("404 NOT_FOUND");
        assertThat(service.findAll(true)).hasSize(1);
        assertThat(service.findById(3L, true).active()).isFalse();
        assertThat(service.findImage(3L, true).content()).containsExactly((byte) 105, (byte) 183);
    }

    @Test
    void deactivatesAndReactivatesAProduct() {
        Product product = new Product(request("PS-101"));
        when(products.findById(3L)).thenReturn(Optional.of(product));
        when(products.save(product)).thenReturn(product);

        assertThat(service.setActive(3L, false).active()).isFalse();
        assertThat(product.isActive()).isFalse();
        assertThat(service.setActive(3L, true).active()).isTrue();
        assertThat(product.isActive()).isTrue();
    }

    @Test
    void listsOnlyActiveProductsForClientQueries() {
        when(products.findActiveCatalogByOrderByNameAsc()).thenReturn(List.of(catalogProduct(true)));
        when(products.findCatalogSizes(List.of(3L))).thenReturn(List.of(
                new ProductCatalogSize(3L, "M", BigDecimal.ZERO),
                new ProductCatalogSize(3L, "XL", new BigDecimal("4.00"))));
        when(products.findCatalogColours(List.of(3L))).thenReturn(List.of(new ProductCatalogColour(3L, "Blue")));

        assertThat(service.findAllActive()).hasSize(1);
        assertThat(service.findAllActive().get(0).active()).isTrue();
        assertThat(service.findAllActive().get(0).sizes())
                .containsExactly(
                        new ProductSizeResponse("M", BigDecimal.ZERO, new BigDecimal("21.60")),
                        new ProductSizeResponse("XL", new BigDecimal("4.00"), new BigDecimal("25.20")));
        verify(products, org.mockito.Mockito.times(3)).findActiveCatalogByOrderByNameAsc();
    }

    @Test
    void ordersOneSizeBeforeStandardSizesAndNumericSizesByValue() {
        List<String> unorderedNames =
                List.of("11", "One size", "9", "M", "10.0", "10", "S", "Wide", "boot", "Boot");
        List<ProductRequest.SizeVariantRequest> variants = unorderedNames.stream()
                .map(name -> new ProductRequest.SizeVariantRequest(name, BigDecimal.ZERO))
                .toList();
        Product product = new Product(new ProductRequest(
                "Work boot", "BOOT-102", "FOOTWEAR", new BigDecimal("120.00"),
                "data:image/png;base64,abc", "BIG_BACK", variants, List.of("Black"), BigDecimal.ZERO));
        List<String> expectedOrder =
                List.of("One size", "S", "M", "9", "10", "10.0", "11", "Boot", "boot", "Wide");

        assertThat(ProductResponse.from(product).sizes())
                .extracting(ProductSizeResponse::name)
                .containsExactlyElementsOf(expectedOrder);

        List<ProductCatalogSize> catalogSizes = unorderedNames.stream()
                .map(name -> new ProductCatalogSize(1L, name, BigDecimal.ZERO))
                .toList();
        assertThat(ProductResponse.from(
                        new ProductCatalogItem(
                                1L, "Work boot", "BOOT-102", "FOOTWEAR", new BigDecimal("120.00"),
                                "version", "BIG_BACK", BigDecimal.ZERO, true),
                        catalogSizes,
                        List.of("Black"))
                .sizes())
                .extracting(ProductSizeResponse::name)
                .containsExactlyElementsOf(expectedOrder);
    }

    private ProductCatalogItem catalogProduct(boolean active) {
        return new ProductCatalogItem(
                3L, "Polo shirt", "PS-101", "TOPS", new BigDecimal("24.00"), "version",
                "FRONT_TOP_LEFT", new BigDecimal("10.00"), active);
    }

    private ProductRequest request(String styleNumber) {
        return new ProductRequest(
                "Polo shirt", styleNumber, "TOPS", new BigDecimal("24.00"),
                "data:image/png;base64,abc", "FRONT_TOP_LEFT");
    }
}
