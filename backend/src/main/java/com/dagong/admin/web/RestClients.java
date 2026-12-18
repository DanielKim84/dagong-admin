package com.dagong.admin.web;

import java.net.http.HttpClient;
import java.time.Duration;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

/** 인증 서버·서비스 서버를 부르는 RestClient를 같은 방식(연결·응답 대기 시간 제한)으로 만듭니다. 빈은 ServiceClients가 만듭니다. */
final class RestClients {
    private RestClients() {}

    /**
     * 상대 서버가 응답하지 않아도 요청 스레드가 오래 묶이지 않도록 두 시간 제한을 모두 둡니다.
     * 자바 기본 HttpClient를 씁니다. 예전 HttpURLConnection(SimpleClientHttpRequestFactory)은 PATCH를 보내지 못해
     * 태그 관리의 이름·분류·숨기기(맛다공 PATCH /api/v1/admin/taste-tags/{id})가 프록시에서 막혔습니다.
     * 서비스 서버는 HTTP/2를 켜지 않아 HTTP/1.1로 고정합니다(평문 h2c 업그레이드 시도를 하지 않도록).
     */
    static RestClient create(String baseUrl, Duration connectTimeout, Duration readTimeout) {
        HttpClient httpClient = HttpClient.newBuilder()
                .version(HttpClient.Version.HTTP_1_1)
                .connectTimeout(connectTimeout)
                .build();
        JdkClientHttpRequestFactory requestFactory = new JdkClientHttpRequestFactory(httpClient);
        requestFactory.setReadTimeout(readTimeout);
        return RestClient.builder()
                .baseUrl(baseUrl)
                .requestFactory(requestFactory)
                .build();
    }
}
