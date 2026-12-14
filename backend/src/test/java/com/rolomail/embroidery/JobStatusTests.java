package com.rolomail.embroidery;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class JobStatusTests {
    @ParameterizedTest
    @CsvSource({
        "PENDING, PENDING, false",
        "PENDING, IN_PROGRESS, true",
        "PENDING, COMPLETED, true",
        "IN_PROGRESS, PENDING, false",
        "IN_PROGRESS, IN_PROGRESS, false",
        "IN_PROGRESS, COMPLETED, true",
        "COMPLETED, PENDING, false",
        "COMPLETED, IN_PROGRESS, false",
        "COMPLETED, COMPLETED, false"
    })
    void onlyForward(JobStatus from, JobStatus to, boolean allowed) {
        assertEquals(allowed, from.canMoveTo(to));
    }
}
