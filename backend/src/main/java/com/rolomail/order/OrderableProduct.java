package com.rolomail.order;

import com.rolomail.product.Product;
import java.util.List;
import java.util.Set;

/**
 * What the needs sheet needs to know about a product: whether it can be ordered (BR-13), its sizes and colours, and
 * the embroidery place L'Équipeur set for it (BR-20). Read from the product on every request, never from the client.
 */
record OrderableProduct(Long id, String name, String category, boolean active, Set<String> sizes,
        List<String> colours, String embroideryPlace, String imageVersion) {

    static OrderableProduct of(Product product) {
        return new OrderableProduct(product.getId(), product.getName(), product.getCategory(), product.isActive(),
                Set.copyOf(product.getSizePrices().keySet()), List.copyOf(product.getColours()),
                product.getEmbroideryPlace(), product.getImageVersion());
    }

    String imageUrl() {
        return "/api/products/" + id + "/image?v=" + imageVersion;
    }
}
