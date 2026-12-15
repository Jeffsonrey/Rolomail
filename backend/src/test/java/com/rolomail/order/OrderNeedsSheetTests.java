package com.rolomail.order;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

/** ROL-74 rules on the order itself: what a client may add to the needs sheet (BR-13, BR-20). */
class OrderNeedsSheetTests {

    private static final OrderableProduct POLO = new OrderableProduct(4L, "Polo shirt", "TOPS", true, Set.of("M", "L"),
            List.of("Navy", "Black"), "FRONT_TOP_LEFT", "v1");
    private static final OrderableProduct BOOTS = new OrderableProduct(6L, "Work boots", "FOOTWEAR", true, Set.of("10"),
            List.of(), "NONE", "v2");

    private static BigDecimal quantity(String value) {
        return new BigDecimal(value);
    }

    // Criterion 1: the line keeps the product, size, colour, quantity and notes.
    @Test
    void addsTheProductWithItsSizeColourQuantityAndNotes() throws InterruptedException {
        var draft = Order.draftFor(7L, 3L);
        var before = draft.getUpdatedAt();
        Thread.sleep(2);

        var item = draft.addItem(POLO, " L ", " Navy ", quantity("15"), "  Logo 8 cm wide  ");

        assertThat(draft.getItems()).containsExactly(item);
        assertThat(item.getProductId()).isEqualTo(4L);
        assertThat(item.getSize()).isEqualTo("L");
        assertThat(item.getColour()).isEqualTo("Navy");
        assertThat(item.getQuantity()).isEqualTo(15);
        assertThat(item.getNotes()).isEqualTo("Logo 8 cm wide");
        assertThat(draft.getUpdatedAt()).isAfter(before);
    }

    @Test
    void keepsSeveralLinesInTheOrderTheyWereAdded() {
        var draft = Order.draftFor(7L, 3L);

        draft.addItem(POLO, "L", "Navy", quantity("15"), null);
        draft.addItem(BOOTS, "10", null, quantity("2"), "");

        assertThat(draft.getItems()).extracting(OrderItem::getProductId).containsExactly(4L, 6L);
        assertThat(draft.getItems().get(1).getColour()).isNull();
        assertThat(draft.getItems().get(1).getNotes()).isNull();
    }

    // Criterion 3, BR-13: an inactive product is refused and nothing is added.
    @Test
    void refusesAnInactiveProduct() {
        var draft = Order.draftFor(7L, 3L);
        var retired = new OrderableProduct(9L, "Old cap", "ACCESSORIES", false, Set.of("One size"), List.of(), "BIG_FRONT", "v3");

        assertThatThrownBy(() -> draft.addItem(retired, "One size", null, quantity("1"), null))
                .isInstanceOf(ProductInactiveException.class);
        assertThat(draft.getItems()).isEmpty();
    }

    @Test
    void refusesASizeOrColourTheProductDoesNotHave() {
        var draft = Order.draftFor(7L, 3L);

        assertThatThrownBy(() -> draft.addItem(POLO, "XL", "Pink", quantity("1"), null))
                .isInstanceOfSatisfying(InvalidItemException.class, error -> assertThat(error.fieldErrors())
                        .isEqualTo(Map.of("size", "not_available", "colour", "not_available")));
        assertThat(draft.getItems()).isEmpty();
    }

    @Test
    void needsASizeAndAColourWhenTheProductHasColours() {
        assertThatThrownBy(() -> Order.draftFor(7L, 3L).addItem(POLO, " ", null, quantity("1"), null))
                .isInstanceOfSatisfying(InvalidItemException.class, error -> assertThat(error.fieldErrors())
                        .isEqualTo(Map.of("size", "required", "colour", "required")));
    }

    @Test
    void refusesAColourForAProductWithoutColours() {
        assertThatThrownBy(() -> Order.draftFor(7L, 3L).addItem(BOOTS, "10", "Brown", quantity("1"), null))
                .isInstanceOfSatisfying(InvalidItemException.class, error -> assertThat(error.fieldErrors())
                        .isEqualTo(Map.of("colour", "not_available")));
    }

    @ParameterizedTest
    @CsvSource({"0, min", "-3, min", "10000, max", "1.5, whole_number", "0.5, whole_number"})
    void refusesAQuantityThatIsNotAWholeNumberFrom1To9999(String value, String reason) {
        assertThatThrownBy(() -> Order.draftFor(7L, 3L).addItem(POLO, "L", "Navy", quantity(value), null))
                .isInstanceOfSatisfying(InvalidItemException.class, error -> assertThat(error.fieldErrors())
                        .isEqualTo(Map.of("quantity", reason)));
    }

    @ParameterizedTest
    @CsvSource({"1", "9999", "12.00"})
    void acceptsAWholeQuantityFrom1To9999(String value) {
        var item = Order.draftFor(7L, 3L).addItem(POLO, "L", "Navy", quantity(value), null);

        assertThat(item.getQuantity()).isEqualTo(new BigDecimal(value).intValueExact());
    }

    @Test
    void needsAQuantity() {
        assertThatThrownBy(() -> Order.draftFor(7L, 3L).addItem(POLO, "L", "Navy", null, null))
                .isInstanceOfSatisfying(InvalidItemException.class, error -> assertThat(error.fieldErrors())
                        .isEqualTo(Map.of("quantity", "required")));
    }

    @Test
    void limitsNotesTo500Characters() {
        var draft = Order.draftFor(7L, 3L);

        assertThat(draft.addItem(POLO, "L", "Navy", quantity("1"), "a".repeat(500)).getNotes()).hasSize(500);
        assertThatThrownBy(() -> draft.addItem(POLO, "L", "Navy", quantity("1"), "a".repeat(501)))
                .isInstanceOfSatisfying(InvalidItemException.class, error -> assertThat(error.fieldErrors())
                        .isEqualTo(Map.of("notes", "too_long")));
    }

    // Criterion 2, BR-20: the place shown for a line is always the product's.
    @Test
    void theLineShowsTheEmbroideryPlaceOfTheProduct() {
        var draft = Order.draftFor(7L, 3L);
        draft.addItem(POLO, "L", "Navy", quantity("15"), null);

        var answer = OrderResponse.of(draft, Map.of(4L, POLO));

        assertThat(answer.itemCount()).isEqualTo(1);
        var line = answer.items().getFirst();
        assertThat(line.embroideryPlace()).isEqualTo("FRONT_TOP_LEFT");
        assertThat(line.productName()).isEqualTo("Polo shirt");
        assertThat(line.category()).isEqualTo("TOPS");
        assertThat(line.imageUrl()).isEqualTo("/api/products/4/image?v=v1");
        assertThat(line.size()).isEqualTo("L");
        assertThat(line.colour()).isEqualTo("Navy");
        assertThat(line.quantity()).isEqualTo(15);
    }
}
