package com.dagong.admin.web;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

/** 관리자 화면 요청을 서비스 서버 관리자 API로 옮길 때 주소·검색 조건·토큰이 그대로 가는지 확인합니다. */
class ServiceProxyControllerTest {
    private static final String SERVICE_URL = "http://matdagong.test";

    @Test
    void 브라우저가_인코딩한_검색_조건을_다시_인코딩하지_않고_토큰과_함께_넘긴다() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo(SERVICE_URL + "/api/v1/admin/photos?status=NEW&cursor=1794%7CRECORD%7Cabc"))
                .andExpect(method(HttpMethod.GET))
                .andExpect(header("Authorization", "Bearer token"))
                .andRespond(withSuccess("{}", MediaType.APPLICATION_JSON));
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/v1/matdagong/photos");
        request.setQueryString("status=NEW&cursor=1794%7CRECORD%7Cabc");
        request.addHeader("Authorization", "Bearer token");

        ServiceRelay.relay(ServiceProxyController.forward(
                builder.build(), SERVICE_URL, request, ServiceProxyController.MATDAGONG_PREFIX, null));

        server.verify();
    }

    @Test
    void 관리자_API_밖으로_나가는_경로는_넘기지_않는다() {
        for (String uri :
                new String[] {"/api/v1/matdagong/../places", "/api/v1/matdagong//x", "/api/v1/matdagong/%2e%2e/x"}) {
            MockHttpServletRequest request = new MockHttpServletRequest("GET", uri);
            assertThatThrownBy(() -> ServiceProxyController.forward(
                            RestClient.create(), SERVICE_URL, request, ServiceProxyController.MATDAGONG_PREFIX, null))
                    .isInstanceOf(ResponseStatusException.class);
        }
    }
}
