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
import com.rolomail.client.ClientRepository;
import com.rolomail.product.Product;
import com.rolomail.product.ProductRepository;
import com.rolomail.store.StoreService;
import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

/**
 * ROL-26 rules: a draft belongs to the company of the signed-in account, and only that company reads it.
 * ROL-28 rules: the company keeps a pick-up store on its draft, and only an active franchise store.
 * ROL-74 rules: the company reopens its draft and adds only existing, active products to it.
 * ROL-29 rules: the company places its own draft once, and only with items and a store; a number is taken only then.
 */
class OrderServiceTests {

    private final OrderRepository orders = mock(OrderRepository.class);
    private final StoreService stores = mock(StoreService.class);
    private final ProductRepository products = mock(ProductRepository.class);
    private final ClientRepository clients = mock(ClientRepository.class);
    private final OrderNumbers numbers = mock(OrderNumbers.class);
    private final OrderService service = new OrderService(orders, stores, products, clients, numbers);

    private static Product product(Long id, boolean active) {
        var product = mock(Product.class);
        when(product.getId()).thenReturn(id);
        when(product.getName()).thenReturn("Polo shirt");
        when(product.getCategory()).thenReturn("TOPS");
        when(product.isActive()).thenReturn(active);
        when(product.getSizePrices()).thenReturn(new LinkedHashMap<>(Map.of("L", BigDecimal.ZERO)));
        when(product.getColours()).thenReturn(List.of("Navy"));
        when(product.getEmbroideryPlace()).thenReturn("FRONT_TOP_LEFT");
        when(product.getImageVersion()).thenReturn("v1");
        return product;
    }

    private static AddItemRequest polo(Long productId) {
        return new AddItemRequest(productId, "L", "Navy", BigDecimal.valueOf(15), "Logo 8 cm wide");
    }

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
        verify(clients).findForUpdate(7L);
    }

    @Test
    void givesBackTheDraftTheCompanyAlreadyHas() {
        var existing = Order.draftFor(7L, 4L);
        when(orders.findFirstByClientIdAndStatusOrderByUpdatedAtDescIdDesc(7L, OrderStatus.DRAFT))
                .thenReturn(Optional.of(existing));

        var draft = service.createDraft(client(7L));

        assertThat(draft.companyId()).isEqualTo(7L);
        verify(clients).findForUpdate(7L);
        verify(orders, never()).save(any());
    }

    @Test
    void refusesADraftWithoutACompany() {
        assertThatThrownBy(() -> service.createDraft(client(null))).isInstanceOf(NoCompanyException.class);
        verify(clients, never()).findForUpdate(any());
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
        when(orders.findForUpdate(5L)).thenReturn(Optional.of(draft));
        when(stores.isActive(2L)).thenReturn(true);

        var answer = service.choosePickUpStore(5L, 2L, client(7L));

        assertThat(answer.pickUpStoreId()).isEqualTo(2L);
        assertThat(draft.getPickUpStoreId()).isEqualTo(2L);
        // Locked, so it cannot slip in while the order is placed (ROL-29 review).
        verify(orders, never()).findById(any());
    }

    // ROL-28, second criterion: no store chosen is refused.
    @Test
    void refusesToKeepNoStore() {
        var draft = Order.draftFor(7L, 3L);
        when(orders.findForUpdate(5L)).thenReturn(Optional.of(draft));

        assertThatThrownBy(() -> service.choosePickUpStore(5L, null, client(7L)))
                .isInstanceOf(PickUpStoreRequiredException.class);
        verify(stores, never()).isActive(any());
        assertThat(draft.getPickUpStoreId()).isNull();
    }

    @Test
    void refusesAStoreThatIsNotAnActiveFranchiseStore() {
        var draft = Order.draftFor(7L, 3L);
        when(orders.findForUpdate(5L)).thenReturn(Optional.of(draft));
        when(stores.isActive(99L)).thenReturn(false);

        assertThatThrownBy(() -> service.choosePickUpStore(5L, 99L, client(7L)))
                .isInstanceOf(StoreNotFoundException.class);
        assertThat(draft.getPickUpStoreId()).isNull();
    }

    @Test
    void refusesToChooseAStoreOnADraftOfAnotherCompany() {
        var draft = Order.draftFor(8L, 4L);
        when(orders.findForUpdate(5L)).thenReturn(Optional.of(draft));

        assertThatThrownBy(() -> service.choosePickUpStore(5L, 2L, client(7L)))
                .isInstanceOf(OrderNotFoundException.class);
        verify(stores, never()).isActive(any());
        assertThat(draft.getPickUpStoreId()).isNull();
    }

    @Test
    void refusesToChooseAStoreWithoutACompany() {
        assertThatThrownBy(() -> service.choosePickUpStore(5L, 2L, client(null)))
                .isInstanceOf(NoCompanyException.class);
        verify(orders, never()).findForUpdate(any());
    }

    // ROL-74, criterion 1: the line is added to the draft of the company, with the product's place.
    @Test
    void addsAnActiveProductToADraftOfItsOwnCompany() {
        var draft = Order.draftFor(7L, 3L);
        var polo = product(4L, true);
        when(orders.findForUpdate(5L)).thenReturn(Optional.of(draft));
        when(orders.save(draft)).thenReturn(draft);
        when(products.findById(4L)).thenReturn(Optional.of(polo));
        when(products.findAllById(List.of(4L))).thenReturn(List.of(polo));

        var answer = service.addItem(5L, polo(4L), client(7L));

        assertThat(draft.getItems()).hasSize(1);
        assertThat(answer.itemCount()).isEqualTo(1);
        var line = answer.items().getFirst();
        assertThat(line.productName()).isEqualTo("Polo shirt");
        assertThat(line.colour()).isEqualTo("Navy");
        assertThat(line.notes()).isEqualTo("Logo 8 cm wide");
        assertThat(line.embroideryPlace()).isEqualTo("FRONT_TOP_LEFT");
        verify(orders, never()).findById(any());
    }

    // ROL-74, criterion 3 (BR-13): an inactive product is refused.
    @Test
    void refusesAnInactiveProduct() {
        var draft = Order.draftFor(7L, 3L);
        var retired = product(4L, false);
        when(orders.findForUpdate(5L)).thenReturn(Optional.of(draft));
        when(products.findById(4L)).thenReturn(Optional.of(retired));

        assertThatThrownBy(() -> service.addItem(5L, polo(4L), client(7L)))
                .isInstanceOf(ProductInactiveException.class);
        assertThat(draft.getItems()).isEmpty();
        verify(orders, never()).save(any());
    }

    @Test
    void refusesAProductThatDoesNotExistOrIsMissing() {
        when(orders.findForUpdate(5L)).thenReturn(Optional.of(Order.draftFor(7L, 3L)));
        when(products.findById(4L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.addItem(5L, polo(4L), client(7L)))
                .isInstanceOf(ProductNotFoundException.class);
        assertThatThrownBy(() -> service.addItem(5L, polo(null), client(7L)))
                .isInstanceOf(ProductNotFoundException.class);
        verify(products, never()).findById(null);
        verify(orders, never()).save(any());
    }

    @Test
    void refusesToAddToADraftOfAnotherCompany() {
        when(orders.findForUpdate(5L)).thenReturn(Optional.of(Order.draftFor(8L, 4L)));

        assertThatThrownBy(() -> service.addItem(5L, polo(4L), client(7L)))
                .isInstanceOf(OrderNotFoundException.class);
        verify(products, never()).findById(any());
    }

    @Test
    void refusesToAddWithoutACompany() {
        assertThatThrownBy(() -> service.addItem(5L, polo(4L), client(null)))
                .isInstanceOf(NoCompanyException.class);
        verify(orders, never()).findForUpdate(any());
    }

    // ROL-74, criterion 1: the client reopens the draft of the company.
    @Test
    void reopensTheCurrentDraftOfTheCompany() {
        when(orders.findFirstByClientIdAndStatusOrderByUpdatedAtDescIdDesc(7L, OrderStatus.DRAFT))
                .thenReturn(Optional.of(Order.draftFor(7L, 3L)));

        var answer = service.currentDraft(client(7L));

        assertThat(answer.companyId()).isEqualTo(7L);
        assertThat(answer.items()).isEmpty();
        verify(products, never()).findAllById(any());
    }

    @Test
    void answersNotFoundWhenTheCompanyHasNoDraftYet() {
        when(orders.findFirstByClientIdAndStatusOrderByUpdatedAtDescIdDesc(7L, OrderStatus.DRAFT))
                .thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.currentDraft(client(7L))).isInstanceOf(OrderNotFoundException.class);
    }

    @Test
    void refusesToReopenWithoutACompany() {
        assertThatThrownBy(() -> service.currentDraft(client(null))).isInstanceOf(NoCompanyException.class);
        verify(orders, never()).findFirstByClientIdAndStatusOrderByUpdatedAtDescIdDesc(any(), any());
    }

    private static Order readyDraft(Long companyId) {
        var draft = Order.draftFor(companyId, 3L);
        var polo = new OrderableProduct(4L, "Polo shirt", "TOPS", true, Set.of("L"), List.of("Navy"),
                "FRONT_TOP_LEFT", "v1");
        draft.addItem(polo, "L", "Navy", BigDecimal.ONE, null);
        draft.choosePickUpStore(2L);
        return draft;
    }

    // ROL-29, criteria 1 and 3: the draft is SUBMITTED with the next number and its submission date.
    @Test
    void placesADraftOfItsOwnCompanyWithTheNextNumber() {
        var draft = readyDraft(7L);
        var polo = product(4L, true);
        when(products.findAllById(List.of(4L))).thenReturn(List.of(polo));
        when(orders.findForUpdate(5L)).thenReturn(Optional.of(draft));
        when(orders.saveAndFlush(draft)).thenReturn(draft);
        when(numbers.next(any())).thenReturn("ORD-2026-037");

        var answer = service.place(5L, client(7L));

        assertThat(answer.status()).isEqualTo(OrderStatus.SUBMITTED);
        assertThat(answer.orderNumber()).isEqualTo("ORD-2026-037");
        assertThat(answer.submittedAt()).isNotNull().isEqualTo(draft.getSubmittedAt());
        verify(numbers).next(draft.getSubmittedAt());
    }

    // ROL-29, criterion 2 (BR-01): no number is taken for a draft without items.
    @Test
    void refusesToPlaceAnEmptyDraftWithoutTakingANumber() {
        var draft = Order.draftFor(7L, 3L);
        draft.choosePickUpStore(2L);
        when(orders.findForUpdate(5L)).thenReturn(Optional.of(draft));

        assertThatThrownBy(() -> service.place(5L, client(7L))).isInstanceOf(EmptyOrderException.class);
        verify(numbers, never()).next(any());
        verify(orders, never()).saveAndFlush(any());
    }

    @Test
    void refusesToPlaceADraftOfAnotherCompany() {
        var draft = readyDraft(8L);
        when(orders.findForUpdate(5L)).thenReturn(Optional.of(draft));

        assertThatThrownBy(() -> service.place(5L, client(7L))).isInstanceOf(OrderNotFoundException.class);
        verify(numbers, never()).next(any());
    }

    @Test
    void refusesToPlaceWithoutACompany() {
        assertThatThrownBy(() -> service.place(5L, client(null))).isInstanceOf(NoCompanyException.class);
        verify(orders, never()).findForUpdate(any());
    }
}
