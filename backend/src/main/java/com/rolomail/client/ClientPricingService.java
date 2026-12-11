package com.rolomail.client;

import com.rolomail.product.ProductRepository;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class ClientPricingService {

    private final ClientRepository clients;
    private final ProductRepository products;
    private final JdbcTemplate jdbc;

    ClientPricingService(ClientRepository clients, ProductRepository products, JdbcTemplate jdbc) {
        this.clients = clients;
        this.products = products;
        this.jdbc = jdbc;
    }

    @Transactional
    public ClientResponse updatePriceLevel(Long id, PriceLevelRequest request) {
        Client client = lockClient(id);
        client.updatePricing(request.priceLevel(), request.approvedCredit());
        return ClientResponse.from(client, client.getContactInformation().getLatitude() == null);
    }

    @Transactional
    public void replaceNegotiatedPrices(Long id, List<NegotiatedPricesRequest.Price> prices) {
        Client client = lockClient(id);
        if (client.getPriceLevel() != PriceLevel.NEGOTIATED) {
            throw new PricingException(HttpStatus.CONFLICT, "negotiatedPriceLevelRequired", Map.of());
        }

        List<Long> productIds = prices.stream().map(NegotiatedPricesRequest.Price::productId).distinct().toList();
        if (productIds.size() != prices.size()) {
            throw new PricingException(HttpStatus.BAD_REQUEST, "validationFailed", Map.of("prices", "duplicateProduct"));
        }
        if (!productIds.isEmpty() && products.countByIdIn(productIds) != productIds.size()) {
            throw new PricingException(HttpStatus.NOT_FOUND, "productNotFound", Map.of());
        }

        jdbc.update("DELETE FROM negotiated_price WHERE client_id = ?", id);
        List<Object[]> rows = prices.stream().map(price -> new Object[]{id, price.productId(), price.amount()}).toList();
        jdbc.batchUpdate("INSERT INTO negotiated_price (client_id, product_id, amount) VALUES (?, ?, ?)", rows);
    }

    private Client lockClient(Long id) {
        return clients.findForUpdate(id).orElseThrow(() -> new ClientNotFoundException(id));
    }
}
