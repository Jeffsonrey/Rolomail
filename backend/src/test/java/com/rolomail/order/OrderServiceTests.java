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
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

/** ROL-26 rules: a draft belongs to the company of the signed-in account, and only that company reads it. */
class OrderServiceTests {

    private final OrderRepository orders = mock(OrderRepository.class);
    private final OrderService service = new OrderService(orders);

    private static SignedInAccount client(Long companyId) {
        return new SignedInAccount(3L, "Julie Tremblay", "client@rolomail.test", Role.BUSINESS_CLIENT, companyId);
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
}
