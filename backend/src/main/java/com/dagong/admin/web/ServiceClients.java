package com.dagong.admin.web;

import java.time.Duration;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.client.RestClient;

/**
 * 관리자 서버가 부르는 서버마다 RestClient를 하나씩만 만듭니다. 인증 서버 클라이언트는 로그인 확인(AdminSessionFilter)·관리자
 * 이름·사용자 관리 중계(AdminController·AdminUserController)가, 맛다공 클라이언트는 화면 요청 전달(ServiceProxyController)과
 * 계정 막기·풀기 두 번째 단계가 같이 씁니다. 받는 쪽은 @Qualifier로 이름을 골라 받습니다.
 */
@Configuration
public class ServiceClients {
    public static final String AUTH_SERVER = "authServer";
    public static final String MATDAGONG_SERVER = "matdagongServer";

    /** 로그인 확인이 요청마다 거치므로 응답 대기를 짧게 둡니다(닿지 못하면 관리자 서버가 503으로 막음). */
    @Bean(AUTH_SERVER)
    RestClient authServer(@Value("${dagong.auth.issuer}") String authUrl) {
        return RestClients.create(authUrl, Duration.ofSeconds(2), Duration.ofSeconds(5));
    }

    /** 사진 목록처럼 큰 응답도 있어 응답 대기를 넉넉히 둡니다. */
    @Bean(MATDAGONG_SERVER)
    RestClient matdagongServer(@Value("${dagong.services.matdagong-url}") String matdagongUrl) {
        return RestClients.create(matdagongUrl, Duration.ofSeconds(2), Duration.ofSeconds(20));
    }
}
