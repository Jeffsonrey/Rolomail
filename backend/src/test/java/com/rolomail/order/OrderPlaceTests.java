package com.rolomail.order;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;

/** ROL-29 rules on the order itself: what placing needs, and that a placed order is locked. */
class OrderPlaceTests {

    private static final OrderableProduct POLO = new OrderableProduct(4L, "Polo shirt", "TOPS", true, Set.of("M", "L"),
            List.of("Navy"), "FRONT_TOP_LEFT", "v1");
    private static final Instant NOW = Instant.parse("2026-12-15T15:00:00Z");

    private static Order readyDraft() {
        var draft = Order.draftFor(7L, 3L);
        draft.addItem(POLO, "L", "Navy", new BigDecimal("15"), null);
        draft.choosePickUpStore(4L);
        return draft;
    }

    // Criterion 1 and 3: the draft becomes SUBMITTED with its number and submission date.
    @Test
    void placingADraftSubmitsItWithItsNumberAndDate() {
        var draft = readyDraft();

        draft.place("ORD-2026-037", NOW);

        assertThat(draft.getStatus()).isEqualTo(OrderStatus.SUBMITTED);
        assertThat(draft.getOrderNumber()).isEqualTo("ORD-2026-037");
        assertThat(draft.getSubmittedAt()).isEqualTo(NOW);
        assertThat(draft.getUpdatedAt()).isEqualTo(NOW);
    }

    @Test
    void aDraftHasNoNumberOrSubmissionDate() {
        var draft = readyDraft();

        assertThat(draft.getOrderNumber()).isNull();
        assertThat(draft.getSubmittedAt()).isNull();
    }

    // Criterion 2, BR-01: a draft without items is refused, even with a store.
    @Test
    void refusesADraftWithoutItems() {
        var draft = Order.draftFor(7L, 3L);
        draft.choosePickUpStore(4L);

        assertThatThrownBy(() -> draft.place("ORD-2026-001", NOW)).isInstanceOf(EmptyOrderException.class);
        assertThat(draft.getStatus()).isEqualTo(OrderStatus.DRAFT);
        assertThat(draft.getOrderNumber()).isNull();
    }

    // BR-19: a draft without a pick-up store is refused.
    @Test
    void refusesADraftWithoutAStore() {
        var draft = Order.draftFor(7L, 3L);
        draft.addItem(POLO, "L", "Navy", BigDecimal.ONE, null);

        assertThatThrownBy(() -> draft.place("ORD-2026-001", NOW)).isInstanceOf(PickUpStoreRequiredException.class);
        assertThat(draft.getStatus()).isEqualTo(OrderStatus.DRAFT);
    }

    // Placing twice is refused and the first number stays.
    @Test
    void placingTwiceIsRefusedAndKeepsTheFirstNumber() {
        var order = readyDraft();
        order.place("ORD-2026-037", NOW);

        assertThatThrownBy(() -> order.place("ORD-2026-038", NOW.plusSeconds(60)))
                .isInstanceOfSatisfying(OrderAlreadyPlacedException.class,
                        error -> assertThat(error.orderNumber()).isEqualTo("ORD-2026-037"));
        assertThat(order.getOrderNumber()).isEqualTo("ORD-2026-037");
        assertThat(order.getSubmittedAt()).isEqualTo(NOW);
    }

    // Criterion 1: a submitted order cannot be edited.
    @Test
    void aPlacedOrderTakesNoNewItem() {
        var order = readyDraft();
        order.place("ORD-2026-037", NOW);

        assertThatThrownBy(() -> order.addItem(POLO, "M", "Navy", BigDecimal.ONE, null))
                .isInstanceOf(OrderNotDraftException.class);
        assertThat(order.getItems()).hasSize(1);
    }

    @Test
    void aPlacedOrderKeepsItsStore() {
        var order = readyDraft();
        order.place("ORD-2026-037", NOW);

        assertThatThrownBy(() -> order.choosePickUpStore(2L)).isInstanceOf(OrderNotDraftException.class);
        assertThat(order.getPickUpStoreId()).isEqualTo(4L);
    }
}
