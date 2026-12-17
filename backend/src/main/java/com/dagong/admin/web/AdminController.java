package com.dagong.admin.web;

import java.time.Duration;
import java.util.List;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.client.RestClient;

/** 관리자 화면이 읽는 공통 정보입니다: 로그인한 관리자 이름, 위쪽 서비스 탭, 처리한 관리자 이름. */
@RestController
public class AdminController {
    /**
     * 관리자 화면 위쪽 탭입니다. ready가 false면 화면이 "준비 중"으로 보여 주고 누를 수 없습니다. 서비스를 더하면
     * application.yml dagong.services와 ServiceProxyController에 그 서버 주소도 함께 더합니다.
     */
    static final List<AdminService> SERVICES =
            List.of(new AdminService("matdagong", "맛다공", true), new AdminService("yeodagong", "여다공", false));

    private final RestClient authServer;

    public AdminController(@Value("${dagong.auth.issuer}") String authUrl) {
        this.authServer = RestClients.create(authUrl, Duration.ofSeconds(2), Duration.ofSeconds(5));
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

    /** 처리한 관리자의 이름입니다. 서비스 DB는 계정 UUID만 남기므로 "처리 끝" 목록이 이름을 여기서 묻습니다(인증 서버에 그대로 전달). */
    @GetMapping("/api/v1/accounts/names")
    public ResponseEntity<byte[]> names(
            @RequestHeader(HttpHeaders.AUTHORIZATION) String authorization, @RequestParam List<UUID> ids) {
        String query = String.join(",", ids.stream().map(UUID::toString).toList());
        return ServiceRelay.relay(authServer
                .get()
                .uri(uri -> uri.path("/api/v1/admin/accounts/names")
                        .queryParam("ids", query)
                        .build())
                .header(HttpHeaders.AUTHORIZATION, authorization));
    }

    public record AdminService(String code, String name, boolean ready) {}
}
