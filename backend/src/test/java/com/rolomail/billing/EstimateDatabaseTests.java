package com.rolomail.billing;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.tuple;

import com.rolomail.TestcontainersConfiguration;
import com.rolomail.account.TestTokens;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

/** ROL-75: the estimate tables against PostgreSQL. Each test is rolled back. */
@SpringBootTest
@Import({TestcontainersConfiguration.class, TestTokens.class})
@Transactional
class EstimateDatabaseTests {

    private static final BigDecimal TEN = new BigDecimal("10");

    @Autowired
    private EstimateRepository estimates;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private EntityManager entityManager;

    private Long salesId;
    private Long orderId;

    @BeforeEach
    void setUp() {
        var clientId = jdbc.queryForObject("""
                INSERT INTO client (company_name, contact_name) VALUES ('Les Entreprises Gagné', 'Luc Gagné')
                RETURNING id""", Long.class);
        salesId = jdbc.queryForObject("""
                INSERT INTO app_user (name, email, role, active)
                VALUES ('Marc Tremblay', 'marc-estimate@rolomail.test', 'SALES_REPRESENTATIVE', TRUE)
                RETURNING id""", Long.class);
        orderId = jdbc.queryForObject("""
                INSERT INTO customer_order (client_id, created_by) VALUES (?, ?) RETURNING id""",
                Long.class, clientId, salesId);
    }

    @Test
    void keepsTheEstimateWithItsLinesInOrder() {
        var draft = Estimate.draftFor(orderId, salesId, TEN);
        draft.addProductLine("Polo shirt, M", 30, new BigDecimal("24.00"), TEN);
        draft.addEmbroideryLine("Embroidery", 30, new BigDecimal("6.50"));
        var id = estimates.saveAndFlush(draft).getId();
        entityManager.clear();

        var saved = estimates.findById(id).orElseThrow();

        assertThat(saved.getOrderId()).isEqualTo(orderId);
        assertThat(saved.getPreparedBy()).isEqualTo(salesId);
        assertThat(saved.getStatus()).isEqualTo(EstimateStatus.DRAFT);
        assertThat(saved.getCreatedAt()).isNotNull();
        assertThat(saved.getTotalAmount()).isEqualTo(draft.getTotalAmount());
        assertThat(saved.getLines())
                .extracting(EstimateLine::getType, EstimateLine::getDescription, EstimateLine::getQuantity,
                        EstimateLine::getUnitPrice, EstimateLine::getLineTotal)
                .containsExactly(
                        tuple(EstimateLineType.PRODUCT, "Polo shirt, M", 30,
                                new BigDecimal("24.00"), new BigDecimal("720.00")),
                        tuple(EstimateLineType.EMBROIDERY, "Embroidery", 30,
                                new BigDecimal("6.50"), new BigDecimal("195.00")));
    }

    @Test
    void refusesASecondOpenEstimateForTheSameOrder() {
        estimates.saveAndFlush(Estimate.draftFor(orderId, salesId, TEN));
        var second = Estimate.draftFor(orderId, salesId, TEN);

        assertThatThrownBy(() -> estimates.saveAndFlush(second))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("estimate_one_open_per_order");
    }

    @Test
    void allowsARevisedEstimateAfterADeclinedOne() {
        estimates.saveAndFlush(Estimate.draftFor(orderId, salesId, TEN));
        jdbc.update("UPDATE estimate SET status = 'DECLINED' WHERE order_id = ?", orderId);

        var revised = estimates.saveAndFlush(Estimate.draftFor(orderId, salesId, TEN));

        assertThat(revised.getId()).isNotNull();
    }
}
