package com.rolomail.billing;

/** Where an estimate is in UC-02. ROL-75 only creates drafts; sending and answering come with the next tickets. */
public enum EstimateStatus {
    DRAFT,
    SENT,
    APPROVED,
    DECLINED
}
