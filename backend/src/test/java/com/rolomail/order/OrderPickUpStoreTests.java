package com.rolomail.order;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;

/** BR-19 on the order itself (ROL-28): every placed order has a pick-up store. */
class OrderPickUpStoreTests {

    private static final OrderableProduct CAP = new OrderableProduct(5L, "Cap", "ACCESSORIES", true, Set.of("One size"),
            List.of(), "BIG_FRONT", "v1");

    /** A draft with one item, so only the store is missing (BR-01 is tested in {@link OrderPlaceTests}). */
    private static Order draftWithAnItem() {
        var draft = Order.draftFor(7L, 3L);
        draft.addItem(CAP, "One size", null, BigDecimal.ONE, null);
        return draft;
    }

    @Test
    void aNewDraftHasNoStoreAndCannotBePlaced() {
        var draft = draftWithAnItem();

        assertThat(draft.getPickUpStoreId()).isNull();
        assertThatThrownBy(draft::ensureReadyToPlace).isInstanceOf(PickUpStoreRequiredException.class);
    }

    @Test
    void aDraftWithAStoreCanBePlaced() {
        var draft = draftWithAnItem();

        draft.choosePickUpStore(4L);

        assertThat(draft.getPickUpStoreId()).isEqualTo(4L);
        assertThatCode(draft::ensureReadyToPlace).doesNotThrowAnyException();
    }

    @Test
    void choosingAStoreUpdatesTheDraft() throws InterruptedException {
        var draft = Order.draftFor(7L, 3L);
        var before = draft.getUpdatedAt();
        Thread.sleep(2);

        draft.choosePickUpStore(4L);

        assertThat(draft.getUpdatedAt()).isAfter(before);
        assertThat(draft.getCreatedAt()).isEqualTo(before);
    }

    @Test
    void theClientCanChangeTheStore() {
        var draft = Order.draftFor(7L, 3L);
        draft.choosePickUpStore(4L);

        draft.choosePickUpStore(2L);

        assertThat(draft.getPickUpStoreId()).isEqualTo(2L);
    }

    @Test
    void noStoreIsRefusedAndKeepsTheStoreAlreadyChosen() {
        var draft = Order.draftFor(7L, 3L);
        draft.choosePickUpStore(4L);
        var updatedAt = draft.getUpdatedAt();

        assertThatThrownBy(() -> draft.choosePickUpStore(null)).isInstanceOf(PickUpStoreRequiredException.class);
        assertThat(draft.getPickUpStoreId()).isEqualTo(4L);
        assertThat(draft.getUpdatedAt()).isEqualTo(updatedAt);
    }
}
