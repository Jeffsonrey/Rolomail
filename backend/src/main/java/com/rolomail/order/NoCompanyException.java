package com.rolomail.order;

/** A Business Client account without a company cannot order (ROL-26, second criterion). */
final class NoCompanyException extends RuntimeException {}
