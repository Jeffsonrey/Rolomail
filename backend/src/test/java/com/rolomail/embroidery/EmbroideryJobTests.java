package com.rolomail.embroidery;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.rolomail.TestcontainersConfiguration;
import com.rolomail.account.TestTokens;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;

@SpringBootTest(properties = "spring.flyway.locations=classpath:db/migration,classpath:db/dev-seed")
@Import({TestcontainersConfiguration.class, TestTokens.class})
@Transactional
class EmbroideryJobTests {
    private MockMvc mvc;

    private org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder change(long id, String status) {
        return patch("/api/embroidery/jobs/{id}/status", id)
                .contentType("application/json").content("{\"status\":\"" + status + "\",\"note\":\"Checked\"}");
    }

    @Test
    void onlyEmployeesCanChangeStatus() throws Exception {
        mvc.perform(change(1, "COMPLETED").with(user("sales").roles("SALES_REPRESENTATIVE")))
                .andExpect(status().isForbidden());
    }

    @Test
    void recordsEachChangeAndOnlyReadiesTheOrderAfterItsLastJob(@Autowired JdbcTemplate jdbc) throws Exception {
        var worker = user("worker").roles("EMBROIDERY_EMPLOYEE");
        long order = jdbc.queryForObject("""
                SELECT min(i.order_id) FROM order_item i JOIN embroidery_job j ON j.order_item_id = i.id
                WHERE j.status = 'IN_PROGRESS'
                """, Long.class);
        var jobs = jdbc.queryForList("""
                SELECT j.id FROM embroidery_job j JOIN order_item i ON j.order_item_id = i.id
                WHERE i.order_id = ? AND j.status <> 'COMPLETED' ORDER BY j.status DESC
                """, Long.class, order);
        long first = jobs.get(0);
        String orderStatus = "SELECT status FROM customer_order WHERE id = ?";
        mvc.perform(change(first, "IN_PROGRESS").with(worker)).andExpect(status().isOk());
        mvc.perform(change(first, "COMPLETED").with(worker)).andExpect(status().isOk());
        assertEquals("IN_PRODUCTION", jdbc.queryForObject(orderStatus, String.class, order));
        assertEquals(java.util.List.of("PENDING:IN_PROGRESS", "IN_PROGRESS:COMPLETED"), jdbc.queryForList("""
                SELECT previous_status || ':' || new_status FROM embroidery_job_status_history
                WHERE job_id = ? AND changed_by = 'worker' AND note = 'Checked' ORDER BY id
                """, String.class, first));
        mvc.perform(change(jobs.get(1), "COMPLETED").with(worker)).andExpect(status().isOk())
                .andExpect(jsonPath("$.job.orderStatus").value("READY"));
        mvc.perform(get("/api/embroidery/jobs/{id}", first).with(user("sales").roles("SALES_REPRESENTATIVE")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.job.id").value(first))
                .andExpect(jsonPath("$.history[0].status").value("COMPLETED"))
                .andExpect(jsonPath("$.history[0].note").value("Checked"))
                .andExpect(jsonPath("$.history[1].status").value("IN_PROGRESS"));
        assertEquals("READY", jdbc.queryForObject(orderStatus, String.class, order));
    }

    @Test
    void skipsInProgressAndRejectsReversal(@Autowired JdbcTemplate jdbc) throws Exception {
        var worker = user("worker").roles("EMBROIDERY_EMPLOYEE");
        long id = jdbc.queryForObject("SELECT min(id) FROM embroidery_job WHERE status = 'PENDING'", Long.class);
        mvc.perform(change(id, "COMPLETED").with(worker)).andExpect(status().isOk());
        mvc.perform(change(id, "PENDING").with(worker)).andExpect(status().isConflict());
        assertEquals("COMPLETED", jdbc.queryForObject("SELECT status FROM embroidery_job WHERE id = ?", String.class, id));
        assertEquals(1, jdbc.queryForObject("""
                SELECT count(*) FROM embroidery_job_status_history WHERE job_id = ? AND new_status = 'COMPLETED'
                """, Integer.class, id));
    }

    @BeforeEach
    void setup(@Autowired WebApplicationContext context) {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }

    @ParameterizedTest
    @ValueSource(strings = {"SALES_REPRESENTATIVE", "EMBROIDERY_EMPLOYEE"})
    void listsSeparateItems(String role) throws Exception {
        mvc.perform(get("/api/embroidery/jobs").with(user("worker").roles(role)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(31))
                .andExpect(jsonPath("$[?(@.status == 'PENDING')]").value(org.hamcrest.Matchers.hasSize(8)))
                .andExpect(jsonPath("$[?(@.status == 'IN_PROGRESS')]").value(org.hamcrest.Matchers.hasSize(5)))
                .andExpect(jsonPath("$[?(@.status == 'COMPLETED')]").value(org.hamcrest.Matchers.hasSize(18)))
                .andExpect(jsonPath("$[?(@.product == 'Polo' && @.status == 'PENDING' && @.place == 'FRONT_TOP_LEFT' && @.stitchText == 'ABC Construction')].logoPreview").isNotEmpty());
    }

    @ParameterizedTest
    @ValueSource(strings = {"BUSINESS_CLIENT", "ADMINISTRATOR"})
    void refusesOtherRoles(String role) throws Exception {
        mvc.perform(get("/api/embroidery/jobs").with(user("other").roles(role)))
                .andExpect(status().isForbidden());
    }

    @ParameterizedTest
    @ValueSource(strings = {"DEV-EMB-1", "DEV-EMB-2", "DEV-EMB-3", "DEV-EMB-CAP"})
    void salesCanLoadSampleThumbnails(String style, @Autowired JdbcTemplate jdbc) throws Exception {
        Long id = jdbc.queryForObject("SELECT id FROM product WHERE style_number = ?", Long.class, style);
        mvc.perform(get("/api/products/{id}/image", id).with(user("sales").roles("SALES_REPRESENTATIVE")))
                .andExpect(status().isOk())
                .andExpect(content().contentType("image/png"));
    }

    @Test
    void capDetailsIncludeTheOrderAndItem() throws Exception {
        mvc.perform(get("/api/embroidery/jobs/1044").with(user("worker").roles("EMBROIDERY_EMPLOYEE")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.job.orderId").isNumber())
                .andExpect(jsonPath("$.job.category").value("ACCESSORIES"))
                .andExpect(jsonPath("$.job.colour").value("Black"))
                .andExpect(jsonPath("$.job.client").value("Transport Bouchard"))
                .andExpect(jsonPath("$.job.quantity").value(15))
                .andExpect(jsonPath("$.job.salesRep").value("Marc Tremblay"))
                .andExpect(jsonPath("$.job.dstFilename").value("bouchard-logo.dst"))
                .andExpect(jsonPath("$.job.size").value("One size"))
                .andExpect(jsonPath("$.job.logoPreview").isNotEmpty());
    }

    @Test
    void downloadsTheCapDesignAndStartsProduction() throws Exception {
        var worker = user("worker").roles("EMBROIDERY_EMPLOYEE");
        byte[] file = mvc.perform(get("/api/embroidery/jobs/1044/logo").with(worker))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray();
        org.junit.jupiter.api.Assertions.assertTrue(file.length > 512);
        mvc.perform(change(1044, "IN_PROGRESS").with(worker))
                .andExpect(jsonPath("$.job.orderStatus").value("IN_PRODUCTION"));
    }

    @Test
    void missingJobCannotBeViewedOrUpdated() throws Exception {
        var employee = user("worker").roles("EMBROIDERY_EMPLOYEE");
        mvc.perform(get("/api/embroidery/jobs/{id}", Long.MAX_VALUE).with(employee))
                .andExpect(status().isNotFound());
        mvc.perform(change(Long.MAX_VALUE, "IN_PROGRESS").with(employee))
                .andExpect(status().isNotFound());
    }

    @Test
    void jobWithoutAStitchFileHasNoDownload(@Autowired JdbcTemplate jdbc) throws Exception {
        Long id = jdbc.queryForObject("SELECT min(id) FROM embroidery_job WHERE dst_content IS NULL", Long.class);
        mvc.perform(get("/api/embroidery/jobs/{id}/logo", id).with(user("sales").roles("SALES_REPRESENTATIVE")))
                .andExpect(status().isNotFound());
    }

    @ParameterizedTest
    @ValueSource(strings = {"BUSINESS_CLIENT", "ADMINISTRATOR"})
    void protectsJobDetailsAndStitchFiles(String role) throws Exception {
        var other = user("other").roles(role);
        mvc.perform(get("/api/embroidery/jobs/1044").with(other)).andExpect(status().isForbidden());
        mvc.perform(get("/api/embroidery/jobs/1044/logo").with(other)).andExpect(status().isForbidden());
        mvc.perform(change(1044, "IN_PROGRESS").with(other)).andExpect(status().isForbidden());
    }

    @Test
    void rejectsOversizedNotesWithoutChangingTheJobAndAcceptsTheLimit() throws Exception {
        var employee = user("worker").roles("EMBROIDERY_EMPLOYEE");
        String endpoint = "/api/embroidery/jobs/1044/status";
        String body = "{\"status\":\"IN_PROGRESS\",\"note\":\"%s\"}";
        mvc.perform(patch(endpoint).with(employee).contentType("application/json")
                        .content(body.formatted("a".repeat(301))))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/embroidery/jobs/1044").with(employee))
                .andExpect(jsonPath("$.job.status").value("PENDING"))
                .andExpect(jsonPath("$.history").isEmpty());
        mvc.perform(patch(endpoint).with(employee).contentType("application/json")
                        .content(body.formatted("a".repeat(300))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.history[0].note").value("a".repeat(300)));
    }

    @Test
    void emptyList(@Autowired JdbcTemplate jdbc) throws Exception {
        jdbc.update("DELETE FROM embroidery_job_status_history");
        jdbc.update("DELETE FROM embroidery_job");
        mvc.perform(get("/api/embroidery/jobs").with(user("worker").roles("EMBROIDERY_EMPLOYEE")))
                .andExpect(status().isOk()).andExpect(jsonPath("$").isEmpty());
    }
}
