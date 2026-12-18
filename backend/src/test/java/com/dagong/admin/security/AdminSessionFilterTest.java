package com.dagong.admin.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withNoContent;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withUnauthorizedRequest;

import java.time.Duration;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

/** 로그인 확인 필터가 서명 확인을 통과한 토큰만 인증 서버에 묻고, 답을 기억하는지 확인합니다. */
class AdminSessionFilterTest {
    private static final String AUTH_URL = "http://auth.test";

    @AfterEach
    void clearContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void 서명_확인_전_토큰은_인증_서버에_묻지_않고_넘긴다() throws Exception {
        RestClient.Builder builder = RestClient.builder().baseUrl(AUTH_URL);
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        AdminSessionFilter filter = new AdminSessionFilter(builder.build(), Duration.ofSeconds(30));
        MockFilterChain chain = new MockFilterChain();

        filter.doFilter(adminRequest("Bearer not-a-jwt"), new MockHttpServletResponse(), chain);

        // 서명 확인(SecurityConfig)이 이 요청을 401로 막으므로 여기서는 아무것도 묻지 않습니다.
        server.verify();
        assertThat(chain.getRequest()).isNotNull();
    }

    @Test
    void 서명_확인된_토큰은_한_번만_묻고_답을_기억한다() throws Exception {
        RestClient.Builder builder = RestClient.builder().baseUrl(AUTH_URL);
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo(AUTH_URL + "/api/v1/admin/session"))
                .andExpect(header("Authorization", "Bearer signed-token"))
                .andRespond(withNoContent());
        AdminSessionFilter filter = new AdminSessionFilter(builder.build(), Duration.ofSeconds(30));
        signIn("signed-token");

        MockFilterChain first = new MockFilterChain();
        filter.doFilter(adminRequest("Bearer signed-token"), new MockHttpServletResponse(), first);
        MockFilterChain second = new MockFilterChain();
        filter.doFilter(adminRequest("Bearer signed-token"), new MockHttpServletResponse(), second);

        server.verify();
        assertThat(first.getRequest()).isNotNull();
        assertThat(second.getRequest()).isNotNull();
    }

    @Test
    void 로그인이_끝난_토큰은_401로_막는다() throws Exception {
        RestClient.Builder builder = RestClient.builder().baseUrl(AUTH_URL);
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo(AUTH_URL + "/api/v1/admin/session")).andRespond(withUnauthorizedRequest());
        AdminSessionFilter filter = new AdminSessionFilter(builder.build(), Duration.ofSeconds(30));
        signIn("revoked-token");
        MockHttpServletResponse response = new MockHttpServletResponse();
        MockFilterChain chain = new MockFilterChain();

        filter.doFilter(adminRequest("Bearer revoked-token"), response, chain);

        server.verify();
        assertThat(response.getStatus()).isEqualTo(401);
        assertThat(chain.getRequest()).isNull();
    }

    private static MockHttpServletRequest adminRequest(String authorization) {
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/v1/services");
        request.addHeader("Authorization", authorization);
        return request;
    }

    /** BearerTokenAuthenticationFilter가 서명을 확인한 뒤 남기는 인증과 같은 모양입니다. */
    private static void signIn(String token) {
        Jwt jwt = Jwt.withTokenValue(token)
                .header("alg", "RS256")
                .subject("00000000-0000-0000-0000-000000000001")
                .build();
        SecurityContextHolder.getContext().setAuthentication(new JwtAuthenticationToken(jwt));
    }
}
