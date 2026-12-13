package com.rolomail.billing;

/** What a line of an estimate charges for. It decides which discount applies (BR-04). */
public enum EstimateLineType {
    PRODUCT,
    EMBROIDERY,
    /** "Logo conversion (DST)": never discounted. */
    CONVERSION_FEE
}
