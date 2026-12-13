package com.rolomail.client;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anySet;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.context.i18n.LocaleContextHolder;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.validation.beanvalidation.LocalValidatorFactoryBean;

class ClientPricingServiceTests {

    private final ClientRepository clients = mock(ClientRepository.class);
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final ClientPricingService pricing = new ClientPricingService(clients, jdbc);

    @Test
    void pricingSelectionDefaultsToStandardAndPreservesExistingCreditWhenOmitted() {
        var client = client();
        assertThat(client.getPriceLevel()).isEqualTo(PriceLevel.STANDARD);
        when(clients.findForUpdate(3L)).thenReturn(Optional.of(client));
        var response = pricing.updatePriceLevel(3L, new PriceLevelRequest(PriceLevel.NEGOTIATED, null));
        assertThat(response.priceLevel()).isEqualTo(PriceLevel.NEGOTIATED);
        assertThat(response.approvedCredit()).isEqualByComparingTo("125.00");

        response = pricing.updatePriceLevel(3L, new PriceLevelRequest(PriceLevel.STANDARD, BigDecimal.ZERO));
        assertThat(response.approvedCredit()).isZero();
    }

    @Test
    void defaultsMissingCreditToZeroOnlyForNegotiatedClients() {
        var client = new Client("Workwear Co.", "Jordan Lee", null, null,
                new ContactInformation("contact@example.ca", "450-555-0100", "100 Main Street",
                        "Longueuil", "QC", "J4K 2V1", null, null));
        when(clients.findForUpdate(3L)).thenReturn(Optional.of(client));

        assertThat(pricing.updatePriceLevel(3L, new PriceLevelRequest(PriceLevel.STANDARD, null))
                .approvedCredit()).isNull();
        assertThat(pricing.updatePriceLevel(3L, new PriceLevelRequest(PriceLevel.NEGOTIATED, null))
                .approvedCredit()).isEqualTo(new BigDecimal("0.00"));
        client.update("Workwear Co.", "Jordan Lee", null, null, client.getContactInformation());
        assertThat(client.getApprovedCredit()).isEqualTo(new BigDecimal("0.00"));
        assertThat(pricing.updatePriceLevel(3L, new PriceLevelRequest(PriceLevel.STANDARD, null))
                .approvedCredit()).isEqualTo(new BigDecimal("0.00"));
    }

    @Test
    void rejectsStandardClientsBeforeAccessingProductsOrPrices() {
        when(clients.findForUpdate(3L)).thenReturn(Optional.of(client()));
        var prices = List.of(new NegotiatedPricesRequest.Price(1L, BigDecimal.ZERO));

        assertThatThrownBy(() -> pricing.replaceNegotiatedPrices(3L, prices))
                .isInstanceOf(PricingException.class).hasMessage("negotiatedPriceLevelRequired");
        verify(clients, never()).countExistingPricingProducts(anySet());
        verifyNoInteractions(jdbc);
    }

    @Test
    void validatesNegotiatedAmountsAndLocalizesTheNegativePriceMessage() {
        try (var validator = new LocalValidatorFactoryBean()) {
            validator.afterPropertiesSet();
            assertThat(validator.validate(pricesWithAmount("0.00"))).isEmpty();
            assertThat(validator.validate(pricesWithAmount("99999999.99"))).isEmpty();
            assertThat(validator.validate(pricesWithAmount("100000000.00"))).isNotEmpty();
            assertThat(validator.validate(pricesWithAmount("0.001"))).isNotEmpty();

            LocaleContextHolder.setLocale(Locale.ENGLISH);
            assertThat(validator.validate(pricesWithAmount("-0.01"))).singleElement()
                    .satisfies(error -> assertThat(error.getMessage()).isEqualTo("Price cannot be below 0."));
            LocaleContextHolder.setLocale(Locale.CANADA_FRENCH);
            assertThat(validator.validate(pricesWithAmount("-0.01"))).singleElement()
                    .satisfies(error -> assertThat(error.getMessage()).isEqualTo("Le prix ne peut pas être inférieur à 0."));
        } finally {
            LocaleContextHolder.resetLocaleContext();
        }
    }

    private NegotiatedPricesRequest pricesWithAmount(String amount) {
        return new NegotiatedPricesRequest(List.of(new NegotiatedPricesRequest.Price(1L, new BigDecimal(amount))));
    }

    private Client client() {
        return new Client("Workwear Co.", "Jordan Lee", null, new BigDecimal("125.00"),
                new ContactInformation("contact@example.ca", "450-555-0100", "100 Main Street",
                        "Longueuil", "QC", "J4K 2V1", null, null));
    }
}
