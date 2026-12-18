package com.dagong.admin.web;

import java.util.List;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.client.RestClient;

/** 관리자 화면 틀이 읽는 공통 정보입니다: 로그인한 관리자 이름, 위쪽 서비스 탭. 계정 이름·정보 중계는 AdminUserController입니다. */
@RestController
public class AdminController {
    /**
     * 관리자 화면 위쪽 탭입니다. ready가 false면 화면이 "준비 중"으로 보여 주고 누를 수 없습니다. 서비스를 더하면
     * application.yml dagong.services, ServiceClients, ServiceProxyController에 그 서버 주소도 함께 더합니다.
     */
    static final List<AdminService> SERVICES =
            List.of(new AdminService("matdagong", "맛다공", true), new AdminService("yeodagong", "여다공", false));

    private final RestClient authServer;

    public AdminController(@Qualifier(ServiceClients.AUTH_SERVER) RestClient authServer) {
        this.authServer = authServer;
    }

    @GetMapping("/api/v1/services")
    public List<AdminService> services() {
        return SERVICES;
    }

    /** 공통 계정 이름은 인증 서버가 갖고 있어 같은 관리자 토큰으로 물어 그대로 돌려줍니다. */
    @GetMapping("/api/v1/me")
    public ResponseEntity<byte[]> me(@RequestHeader(HttpHeaders.AUTHORIZATION) String authorization) {
        return ServiceRelay.relay(
                authServer.get().uri("/api/v1/admin/me").header(HttpHeaders.AUTHORIZATION, authorization));
    }

    public record AdminService(String code, String name, boolean ready) {}
}
