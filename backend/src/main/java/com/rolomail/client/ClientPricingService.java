package com.rolomail.client;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class ClientPricingService {

    private final ClientRepository clients;
    private final JdbcTemplate jdbc;

    ClientPricingService(ClientRepository clients, JdbcTemplate jdbc) {
        this.clients = clients;
        this.jdbc = jdbc;
    }

    @Transactional
    public ClientResponse updatePriceLevel(Long id, PriceLevelRequest request) {
        Client client = lockClient(id);
        client.updatePricing(request.priceLevel(), request.approvedCredit());
        return ClientResponse.from(client, client.getContactInformation().getLatitude() == null);
    }

    @Transactional(readOnly = true)
    public List<NegotiatedPricesRequest.Price> getNegotiatedPrices(Long id) {
        if (!clients.existsById(id)) throw new ClientNotFoundException(id);
        return jdbc.query("SELECT product_id, amount FROM negotiated_price WHERE client_id = ? ORDER BY product_id",
                (row, index) -> new NegotiatedPricesRequest.Price(row.getLong("product_id"), row.getBigDecimal("amount")), id);
    }

    @Transactional
    public void replaceNegotiatedPrices(Long id, List<NegotiatedPricesRequest.Price> prices) {
        Client client = lockClient(id);
        if (client.getPriceLevel() != PriceLevel.NEGOTIATED) {
            throw new PricingException(HttpStatus.CONFLICT, "negotiatedPriceLevelRequired", Map.of());
        }

        Set<Long> productIds = prices.stream().map(NegotiatedPricesRequest.Price::productId).collect(Collectors.toSet());
        if (productIds.size() != prices.size()) {
            throw new PricingException(HttpStatus.BAD_REQUEST, "validationFailed", Map.of("prices", "duplicateProduct"));
        }
        if (!productIds.isEmpty() && clients.countExistingPricingProducts(productIds) != productIds.size()) {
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
