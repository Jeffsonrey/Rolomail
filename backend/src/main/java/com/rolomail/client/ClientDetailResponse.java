package com.rolomail.client;

import com.fasterxml.jackson.annotation.JsonUnwrapped;
import com.rolomail.order.OrderSummary;
import java.util.List;

/** Adds order history to the detail endpoint while keeping the existing client fields at the top level. */
public record ClientDetailResponse(@JsonUnwrapped ClientResponse client, List<OrderSummary> orders) {
}
