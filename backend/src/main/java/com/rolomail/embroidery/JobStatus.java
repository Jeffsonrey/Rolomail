package com.rolomail.embroidery;

enum JobStatus {
    PENDING, IN_PROGRESS, COMPLETED;

    boolean canMoveTo(JobStatus next) {
        return switch (this) {
            case PENDING -> next == IN_PROGRESS || next == COMPLETED;
            case IN_PROGRESS -> next == COMPLETED;
            case COMPLETED -> false;
        };
    }
}
