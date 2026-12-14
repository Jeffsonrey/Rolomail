package com.rolomail.embroidery;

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

    @BeforeEach
    void setup(@Autowired WebApplicationContext context) {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }

    @ParameterizedTest
    @ValueSource(strings = {"SALES_REPRESENTATIVE", "EMBROIDERY_EMPLOYEE"})
    void listsSeparateItems(String role) throws Exception {
        mvc.perform(get("/api/embroidery/jobs").with(user("worker").roles(role)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(29))
                .andExpect(jsonPath("$[?(@.status == 'PENDING')]").value(org.hamcrest.Matchers.hasSize(7)))
                .andExpect(jsonPath("$[?(@.status == 'IN_PROGRESS')]").value(org.hamcrest.Matchers.hasSize(4)))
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
    @ValueSource(strings = {"DEV-EMB-1", "DEV-EMB-2", "DEV-EMB-3"})
    void salesCanLoadSampleThumbnails(String style, @Autowired JdbcTemplate jdbc) throws Exception {
        Long id = jdbc.queryForObject("SELECT id FROM product WHERE style_number = ?", Long.class, style);
        mvc.perform(get("/api/products/{id}/image", id).with(user("sales").roles("SALES_REPRESENTATIVE")))
                .andExpect(status().isOk())
                .andExpect(content().contentType("image/png"));
    }

    @Test
    void emptyList(@Autowired JdbcTemplate jdbc) throws Exception {
        jdbc.update("DELETE FROM embroidery_job");
        mvc.perform(get("/api/embroidery/jobs").with(user("worker").roles("EMBROIDERY_EMPLOYEE")))
                .andExpect(status().isOk()).andExpect(jsonPath("$").isEmpty());
    }
}
