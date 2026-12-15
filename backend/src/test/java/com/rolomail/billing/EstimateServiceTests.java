package com.rolomail.billing;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.rolomail.account.Role;
import com.rolomail.account.SignedInAccount;
import com.rolomail.client.Client;
import com.rolomail.client.ClientRepository;
import com.rolomail.client.PriceLevel;
import com.rolomail.order.Order;
import com.rolomail.order.OrderItem;
import com.rolomail.order.OrderRepository;
import com.rolomail.order.OrderStatus;
import com.rolomail.product.Product;
import com.rolomail.product.ProductRepository;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;

/** ROL-75: which database errors mean "an estimate is already open". The rest is covered by EstimateApiTests. */
class EstimateServiceTests {

    private final EstimateRepository estimates = mock(EstimateRepository.class);
    private final SignedInAccount marc =
            new SignedInAccount(2L, "Marc Tremblay", "marc@rolomail.test", Role.SALES_REPRESENTATIVE, null, null);
    private EstimateService service;

    @BeforeEach
    void setUp() {
        var order = mock(Order.class);
        var item = mock(OrderItem.class);
        var client = mock(Client.class);
        var product = mock(Product.class);
        when(order.getStatus()).thenReturn(OrderStatus.REVIEWED);
        when(order.getClientId()).thenReturn(4L);
        when(order.getItems()).thenReturn(List.of(item));
        when(item.getProductId()).thenReturn(9L);
        when(item.getSize()).thenReturn("M");
        when(item.getQuantity()).thenReturn(30);
        when(client.getPriceLevel()).thenReturn(PriceLevel.STANDARD);
        when(product.getId()).thenReturn(9L);
        when(product.getName()).thenReturn("Polo shirt");
        when(product.getBasePrice()).thenReturn(new BigDecimal("24.00"));
        when(product.getSizePrices()).thenReturn(Map.of("M", BigDecimal.ZERO));
        when(product.getStandardDiscount()).thenReturn(BigDecimal.TEN);

        var orders = mock(OrderRepository.class);
        var clients = mock(ClientRepository.class);
        var products = mock(ProductRepository.class);
        when(orders.findById(7L)).thenReturn(Optional.of(order));
        when(clients.findById(4L)).thenReturn(Optional.of(client));
        when(products.findAllById(any())).thenReturn(List.of(product));
        service = new EstimateService(estimates, orders, clients, products, BigDecimal.TEN);
    }

    @Test
    void theOpenEstimateIndexMeansAnEstimateIsAlreadyOpen() {
        when(estimates.saveAndFlush(any())).thenThrow(new DataIntegrityViolationException(
                "duplicate key value violates unique constraint \"estimate_one_open_per_order\""));

        assertThatThrownBy(() -> service.generate(7L, marc))
                .isInstanceOf(EstimateRefusedException.class)
                .hasMessage("estimate_exists");
    }

    @Test
    void anyOtherDatabaseErrorIsNotHidden() {
        var other = new DataIntegrityViolationException("value too long for type character varying(200)");
        when(estimates.saveAndFlush(any())).thenThrow(other);

        assertThatThrownBy(() -> service.generate(7L, marc)).isSameAs(other);
    }
}
