package com.rolomail.account;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.validation.beanvalidation.LocalValidatorFactoryBean;

class PasswordResetControllerTests {

    private Auth0PasswordResetService service;
    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        service = mock(Auth0PasswordResetService.class);
        LocalValidatorFactoryBean validator = new LocalValidatorFactoryBean();
        validator.afterPropertiesSet();
        mvc = MockMvcBuilders.standaloneSetup(new PasswordResetController(service))
                .setValidator(validator)
                .build();
    }

    @Test
    void returnsTheSameAcceptedResponseForEveryValidEmail() throws Exception {
        String body = """
                {"message":"If an account exists for that email, a password reset link has been sent."}
                """;

        mvc.perform(post("/api/auth/password-reset").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"person@example.com\"}"))
                .andExpect(status().isAccepted())
                .andExpect(content().json(body));
        mvc.perform(post("/api/auth/password-reset").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"unknown@example.com\"}"))
                .andExpect(status().isAccepted())
                .andExpect(content().json(body));

        verify(service).sendResetEmail("person@example.com");
        verify(service).sendResetEmail("unknown@example.com");
    }

    @Test
    void rejectsMalformedEmail() throws Exception {
        mvc.perform(post("/api/auth/password-reset").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"not-an-email\"}"))
                .andExpect(status().isBadRequest());
    }

}
