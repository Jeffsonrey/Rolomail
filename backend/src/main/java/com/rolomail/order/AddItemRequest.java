package com.rolomail.order;

import java.math.BigDecimal;

/**
 * A product the client adds to the needs sheet (ROL-74). There is no embroidery place field: a place sent by the
 * app is ignored, because it always comes from the product (BR-20). The quantity is a decimal so that 1.5 is
 * refused instead of being rounded.
 */
record AddItemRequest(Long productId, String size, String colour, BigDecimal quantity, String notes) {}
