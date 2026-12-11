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
    void listsProductsByNameAndFindsAProductById() {
        Product product = new Product(request("PS-101"));
        when(products.findAllByActiveTrueOrderByNameAsc()).thenReturn(List.of(product));
        when(products.findById(3L)).thenReturn(Optional.of(product));

        assertThat(service.findAll(false)).hasSize(1);
        assertThat(service.findById(3L, false).styleNumber()).isEqualTo("PS-101");
    }

    @Test
    void searchesProductsByNameCategoryAndAvailability() {
        Product product = new Product(request("PS-101"));
        when(products.search("polo", "TOPS", true)).thenReturn(List.of(product));

        assertThat(service.search(" polo ", "TOPS", true))
                .extracting(ProductResponse::styleNumber)
                .containsExactly("PS-101");
        verify(products).search("polo", "TOPS", true);
    }

    @Test
    void escapesLikeWildcardsInSearchNames() {
        when(products.search("polo\\%\\_\\\\", "", null)).thenReturn(List.of());

        assertThat(service.search("polo%_\\", "", null)).isEmpty();

        verify(products).search("polo\\%\\_\\\\", "", null);
    }

    @Test
    void treatsBlankSearchFieldsAsUnfiltered() {
        when(products.search("", "", null)).thenReturn(List.of());

        assertThat(service.search("  ", "", null)).isEmpty();
        verify(products).search("", "", null);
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
        when(products.findAllByOrderByNameAsc()).thenReturn(List.of(product));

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
        Product active = new Product(new ProductRequest(
                "Polo shirt", "PS-101", "TOPS", new BigDecimal("24.00"),
                "data:image/png;base64,abc", "FRONT_TOP_LEFT",
                List.of(
                        new ProductRequest.SizeVariantRequest("M", BigDecimal.ZERO),
                        new ProductRequest.SizeVariantRequest("XL", new BigDecimal("4.00"))),
                List.of("Blue"), new BigDecimal("10.00")));
        when(products.findAllByActiveTrueOrderByNameAsc()).thenReturn(List.of(active));

        assertThat(service.findAllActive()).hasSize(1);
        assertThat(service.findAllActive().get(0).active()).isTrue();
        assertThat(service.findAllActive().get(0).sizes())
                .containsExactly(
                        new ProductSizeResponse("M", BigDecimal.ZERO, new BigDecimal("21.60")),
                        new ProductSizeResponse("XL", new BigDecimal("4.00"), new BigDecimal("25.20")));
        verify(products, org.mockito.Mockito.times(3)).findAllByActiveTrueOrderByNameAsc();
    }

    private ProductRequest request(String styleNumber) {
        return new ProductRequest(
                "Polo shirt", styleNumber, "TOPS", new BigDecimal("24.00"),
                "data:image/png;base64,abc", "FRONT_TOP_LEFT");
    }
}
