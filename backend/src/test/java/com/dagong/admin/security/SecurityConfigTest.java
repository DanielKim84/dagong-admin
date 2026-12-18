package com.dagong.admin.security;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

/**
 * 로그인 확인(AdminSessionFilter)이 보안 필터 줄 안에서 서명 확인 뒤에 도는지 확인합니다. 인증 서버 주소를 닿지 않는 곳으로 두어,
 * 로그인 확인이 돌면 503, 돌지 않으면 서명 확인의 401이 나오게 합니다.
 */
@SpringBootTest(properties = "dagong.auth.issuer=http://127.0.0.1:1")
class SecurityConfigTest {
    @Autowired
    private WebApplicationContext context;

    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.webAppContextSetup(context)
                .apply(springSecurity())
                .build();
    }

    @Test
    void 서명_없는_토큰은_인증_서버에_묻기_전에_401로_막는다() throws Exception {
        mvc.perform(get("/api/v1/services").header("Authorization", "Bearer not-a-jwt"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void 서명_확인된_관리자_토큰은_로그인_확인을_거친다() throws Exception {
        mvc.perform(get("/api/v1/services").with(jwt().authorities(new SimpleGrantedAuthority("ROLE_ADMIN"))))
                .andExpect(status().isServiceUnavailable());
    }
}
