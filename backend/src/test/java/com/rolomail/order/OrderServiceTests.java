package com.rolomail.order;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.rolomail.account.Role;
import com.rolomail.account.SignedInAccount;
import com.rolomail.store.StoreService;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

/**
 * ROL-26 rules: a draft belongs to the company of the signed-in account, and only that company reads it.
 * ROL-28 rules: the company keeps a pick-up store on its draft, and only an active franchise store.
 */
class OrderServiceTests {

    private final OrderRepository orders = mock(OrderRepository.class);
    private final StoreService stores = mock(StoreService.class);
    private final OrderService service = new OrderService(orders, stores);

    private static SignedInAccount client(Long companyId) {
        return new SignedInAccount(3L, "Julie Tremblay", "client@rolomail.test", Role.BUSINESS_CLIENT, companyId, null);
    }

    @Test
    void createsAnEmptyDraftForTheCompanyOfTheSignedInAccount() {
        when(orders.save(any(Order.class))).thenAnswer(call -> call.getArgument(0));

        var draft = service.createDraft(client(7L));

        var saved = ArgumentCaptor.forClass(Order.class);
        verify(orders).save(saved.capture());
        assertThat(saved.getValue().getClientId()).isEqualTo(7L);
        assertThat(saved.getValue().getCreatedBy()).isEqualTo(3L);
        assertThat(saved.getValue().getPickUpStoreId()).isNull();
        assertThat(draft.status()).isEqualTo(OrderStatus.DRAFT);
        assertThat(draft.companyId()).isEqualTo(7L);
        assertThat(draft.itemCount()).isZero();
        assertThat(draft.createdAt()).isEqualTo(draft.updatedAt());
    }

    @Test
    void refusesADraftWithoutACompany() {
        assertThatThrownBy(() -> service.createDraft(client(null))).isInstanceOf(NoCompanyException.class);
        verify(orders, never()).save(any());
    }

    @Test
    void readsADraftOfItsOwnCompany() {
        when(orders.findById(5L)).thenReturn(Optional.of(Order.draftFor(7L, 3L)));

        assertThat(service.find(5L, client(7L)).companyId()).isEqualTo(7L);
    }

    @Test
    void hidesADraftOfAnotherCompany() {
        when(orders.findById(5L)).thenReturn(Optional.of(Order.draftFor(8L, 4L)));

        assertThatThrownBy(() -> service.find(5L, client(7L))).isInstanceOf(OrderNotFoundException.class);
    }

    @Test
    void answersTheSameForAnUnknownDraft() {
        when(orders.findById(5L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.find(5L, client(7L))).isInstanceOf(OrderNotFoundException.class);
    }

    @Test
    void refusesToReadWithoutACompany() {
        assertThatThrownBy(() -> service.find(5L, client(null))).isInstanceOf(NoCompanyException.class);
        verify(orders, never()).findById(any());
    }

    // ROL-28, first criterion: the draft keeps the chosen store.
    @Test
    void keepsThePickUpStoreOnADraftOfItsOwnCompany() {
        var draft = Order.draftFor(7L, 3L);
        when(orders.findById(5L)).thenReturn(Optional.of(draft));
        when(stores.isActive(2L)).thenReturn(true);

        var answer = service.choosePickUpStore(5L, 2L, client(7L));

        assertThat(answer.pickUpStoreId()).isEqualTo(2L);
        assertThat(draft.getPickUpStoreId()).isEqualTo(2L);
    }

    // ROL-28, second criterion: no store chosen is refused.
    @Test
    void refusesToKeepNoStore() {
        var draft = Order.draftFor(7L, 3L);
        when(orders.findById(5L)).thenReturn(Optional.of(draft));

        assertThatThrownBy(() -> service.choosePickUpStore(5L, null, client(7L)))
                .isInstanceOf(PickUpStoreRequiredException.class);
        verify(stores, never()).isActive(any());
        assertThat(draft.getPickUpStoreId()).isNull();
    }

    @Test
    void refusesAStoreThatIsNotAnActiveFranchiseStore() {
        var draft = Order.draftFor(7L, 3L);
        when(orders.findById(5L)).thenReturn(Optional.of(draft));
        when(stores.isActive(99L)).thenReturn(false);

        assertThatThrownBy(() -> service.choosePickUpStore(5L, 99L, client(7L)))
                .isInstanceOf(StoreNotFoundException.class);
        assertThat(draft.getPickUpStoreId()).isNull();
    }

    @Test
    void refusesToChooseAStoreOnADraftOfAnotherCompany() {
        var draft = Order.draftFor(8L, 4L);
        when(orders.findById(5L)).thenReturn(Optional.of(draft));

        assertThatThrownBy(() -> service.choosePickUpStore(5L, 2L, client(7L)))
                .isInstanceOf(OrderNotFoundException.class);
        verify(stores, never()).isActive(any());
        assertThat(draft.getPickUpStoreId()).isNull();
    }

    @Test
    void refusesToChooseAStoreWithoutACompany() {
        assertThatThrownBy(() -> service.choosePickUpStore(5L, 2L, client(null)))
                .isInstanceOf(NoCompanyException.class);
        verify(orders, never()).findById(any());
    }
}
