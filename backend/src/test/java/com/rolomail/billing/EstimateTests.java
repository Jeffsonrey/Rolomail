package com.rolomail.billing;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import org.junit.jupiter.api.Test;

/** ROL-75: the calculation of an estimate (BR-04), line by line and to the cent. */
class EstimateTests {

    private final Estimate estimate = Estimate.draftFor(1L, 2L, percent("10"));

    /** The Standard client screen of the System Document (BL-S3c): $1,412.47. */
    @Test
    void givesTheAmountsOfTheStandardEstimateInTheSystemDocument() {
        estimate.addProductLine("Polo shirt", 30, money("24.00"), percent("10"));
        estimate.addProductLine("Jacket", 5, money("90.00"), percent("10"));
        estimate.addEmbroideryLine("Embroidery", 30, money("6.50"));

        assertThat(estimate.getStatus()).isEqualTo(EstimateStatus.DRAFT);
        assertThat(estimate.getSubtotal()).isEqualTo("1365.00");
        assertThat(estimate.getProductDiscountAmount()).isEqualTo("117.00");
        assertThat(estimate.getEmbroideryDiscountAmount()).isEqualTo("19.50");
        assertThat(estimate.getSubtotalAfterDiscounts()).isEqualTo("1228.50");
        assertThat(estimate.getGstAmount()).isEqualTo("61.43");
        assertThat(estimate.getQstAmount()).isEqualTo("122.54");
        assertThat(estimate.getTotalAmount()).isEqualTo("1412.47");
    }

    @Test
    void usesTheOwnDiscountOfEachProduct() {
        estimate.addProductLine("Polo shirt", 1, money("100.00"), percent("10"));
        estimate.addProductLine("Boots", 1, money("200.00"), percent("25"));

        assertThat(estimate.getProductDiscountAmount()).isEqualTo("60.00");
        assertThat(estimate.getProductDiscountPercent()).isEmpty();
    }

    @Test
    void givesThePercentageWhenEveryProductHasTheSameDiscount() {
        estimate.addProductLine("Polo shirt", 1, money("100.00"), percent("10"));
        estimate.addProductLine("Boots", 1, money("200.00"), percent("10.00"));
        estimate.addEmbroideryLine("Embroidery", 1, money("5.00"));

        assertThat(estimate.getProductDiscountPercent()).hasValueSatisfying(
                percent -> assertThat(percent).isEqualByComparingTo("10"));
    }

    @Test
    void neverDiscountsTheLogoConversionFee() {
        estimate.addEmbroideryLine("Embroidery", 1, money("100.00"));
        estimate.addConversionFeeLine("Logo conversion (DST)", money("25.00"));

        assertThat(estimate.getSubtotal()).isEqualTo("125.00");
        assertThat(estimate.getProductDiscountAmount()).isEqualTo("0.00");
        assertThat(estimate.getEmbroideryDiscountAmount()).isEqualTo("10.00");
        assertThat(estimate.getSubtotalAfterDiscounts()).isEqualTo("115.00");
    }

    /** Three times 0.033 is 0.10 rounded once, but 0.09 when each line is rounded on its own. */
    @Test
    void roundsADiscountOnceAndNotLineByLine() {
        for (var name : new String[] {"Cap", "Scarf", "Socks"}) {
            estimate.addProductLine(name, 1, money("0.33"), percent("10"));
        }

        assertThat(estimate.getProductDiscountAmount()).isEqualTo("0.10");
        assertThat(estimate.getSubtotalAfterDiscounts()).isEqualTo("0.89");
    }

    @Test
    void acceptsTheLimitsOfADiscount() {
        estimate.addProductLine("Sample", 1, money("50.00"), percent("100"));
        estimate.addProductLine("Cap", 2, money("10.00"), percent("0"));

        assertThat(estimate.getProductDiscountAmount()).isEqualTo("50.00");
        assertThat(estimate.getSubtotalAfterDiscounts()).isEqualTo("20.00");
        assertThat(estimate.getTotalAmount()).isEqualTo("23.00");
    }

    @Test
    void startsEmptyAtZero() {
        assertThat(estimate.getLines()).isEmpty();
        assertThat(estimate.getTotalAmount()).isEqualTo("0.00");
        assertThat(estimate.getProductDiscountPercent()).isEmpty();
    }

    @Test
    void refusesALineThatMakesNoSenseAndKeepsTheTotal() {
        estimate.addProductLine("Cap", 1, money("10.00"), percent("0"));

        assertThatThrownBy(() -> estimate.addEmbroideryLine(" ", 1, money("1.00")))
                .hasMessage("Description is required.");
        assertThatThrownBy(() -> estimate.addEmbroideryLine(null, 1, money("1.00")))
                .hasMessage("Description is required.");
        assertThatThrownBy(() -> estimate.addEmbroideryLine("Logo", 0, money("1.00")))
                .hasMessage("Enter a quantity of 1 or more.");
        assertThatThrownBy(() -> estimate.addEmbroideryLine("Logo", 1, money("-0.01")))
                .hasMessage("Price cannot be negative.");
        assertThatThrownBy(() -> estimate.addProductLine("Cap", 1, money("1.00"), percent("-0.01")))
                .hasMessage("Discount must be between 0 and 100.");
        assertThatThrownBy(() -> estimate.addProductLine("Cap", 1, money("1.00"), percent("100.01")))
                .hasMessage("Discount must be between 0 and 100.");

        assertThat(estimate.getLines()).hasSize(1);
        assertThat(estimate.getSubtotal()).isEqualTo("10.00");
    }

    private static BigDecimal money(String amount) {
        return new BigDecimal(amount);
    }

    private static BigDecimal percent(String percent) {
        return new BigDecimal(percent);
    }
}
