package com.dagong.admin.web;

import java.time.Duration;
import java.util.List;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.client.RestClient;

/**
 * "사용자 관리"에서 공통 로그인 서버(dagong-auth)에 묻는 계정 정보와, 두 서버에 차례로 맡기는 계정 막기·풀기입니다.
 *
 * <p>막기는 공통 로그인 서버에서 로그인을 먼저 막고(실패하면 거기서 멈춤), 그다음 맛다공 서버에서 그 맛객을 다른 사람에게 가립니다.
 * 두 번째가 실패하면 화면이 오류를 보여 주고, 관리자가 다시 누르면 첫 번째는 이미 막힌 상태라 그대로 지나가고 두 번째만 다시
 * 합니다(두 서버 모두 같은 요청을 두 번 받아도 기록을 한 번만 남김). 풀기도 같은 순서입니다.
 */
@RestController
public class AdminUserController {
    private final RestClient authServer;
    private final RestClient matdagong;

    public AdminUserController(
            @Value("${dagong.auth.issuer}") String authUrl,
            @Value("${dagong.services.matdagong-url}") String matdagongUrl) {
        this.authServer = RestClients.create(authUrl, Duration.ofSeconds(2), Duration.ofSeconds(5));
        this.matdagong = RestClients.create(matdagongUrl, Duration.ofSeconds(2), Duration.ofSeconds(5));
    }

    /** 목록·상세의 로그인 방법·이메일(가림)·막힌 범위·관리자 여부입니다. */
    @GetMapping("/api/v1/accounts")
    public ResponseEntity<byte[]> accounts(
            @RequestHeader(HttpHeaders.AUTHORIZATION) String authorization, @RequestParam List<UUID> ids) {
        String query = String.join(",", ids.stream().map(UUID::toString).toList());
        return ServiceRelay.relay(authServer
                .get()
                .uri(uri -> uri.path("/api/v1/admin/accounts")
                        .queryParam("ids", query)
                        .build())
                .header(HttpHeaders.AUTHORIZATION, authorization));
    }

    /** 이메일로 찾기입니다. 찾은 계정 UUID로 맛다공 목록(ids)을 다시 거릅니다. */
    @GetMapping("/api/v1/accounts/search")
    public ResponseEntity<byte[]> search(
            @RequestHeader(HttpHeaders.AUTHORIZATION) String authorization, @RequestParam String email) {
        return ServiceRelay.relay(authServer
                .get()
                .uri(uri -> uri.path("/api/v1/admin/accounts/search")
                        .queryParam("email", email)
                        .build())
                .header(HttpHeaders.AUTHORIZATION, authorization));
    }

    /** 관리자 권한 주기·빼기 같은 계정 조치 이력입니다(처리 내역에 합침). */
    @GetMapping("/api/v1/accounts/{accountId}/actions")
    public ResponseEntity<byte[]> actions(
            @RequestHeader(HttpHeaders.AUTHORIZATION) String authorization, @PathVariable UUID accountId) {
        return ServiceRelay.relay(authServer
                .get()
                .uri("/api/v1/admin/accounts/{id}/actions", accountId)
                .header(HttpHeaders.AUTHORIZATION, authorization));
    }

    @PutMapping("/api/v1/accounts/{accountId}/admin")
    public ResponseEntity<byte[]> grantAdmin(
            @RequestHeader(HttpHeaders.AUTHORIZATION) String authorization, @PathVariable UUID accountId) {
        return ServiceRelay.relay(authServer
                .put()
                .uri("/api/v1/admin/accounts/{id}/admin", accountId)
                .header(HttpHeaders.AUTHORIZATION, authorization));
    }

    @DeleteMapping("/api/v1/accounts/{accountId}/admin")
    public ResponseEntity<byte[]> revokeAdmin(
            @RequestHeader(HttpHeaders.AUTHORIZATION) String authorization, @PathVariable UUID accountId) {
        return ServiceRelay.relay(authServer
                .delete()
                .uri("/api/v1/admin/accounts/{id}/admin", accountId)
                .header(HttpHeaders.AUTHORIZATION, authorization));
    }

    /** 본문은 {"scope": "MATDAGONG" | "ALL", "reason": "..."}이고 두 서버에 그대로 넘깁니다. */
    @PostMapping("/api/v1/users/{accountId}/block")
    public ResponseEntity<byte[]> block(
            @RequestHeader(HttpHeaders.AUTHORIZATION) String authorization,
            @PathVariable UUID accountId,
            @RequestBody byte[] body) {
        ResponseEntity<byte[]> login = ServiceRelay.relay(authServer
                .post()
                .uri("/api/v1/admin/accounts/{id}/block", accountId)
                .header(HttpHeaders.AUTHORIZATION, authorization)
                .contentType(MediaType.APPLICATION_JSON)
                .body(body));
        if (!login.getStatusCode().is2xxSuccessful()) return login;
        return ServiceRelay.relay(matdagong
                .post()
                .uri("/api/v1/admin/users/{id}/block", accountId)
                .header(HttpHeaders.AUTHORIZATION, authorization)
                .contentType(MediaType.APPLICATION_JSON)
                .body(body));
    }

    @PostMapping("/api/v1/users/{accountId}/unblock")
    public ResponseEntity<byte[]> unblock(
            @RequestHeader(HttpHeaders.AUTHORIZATION) String authorization, @PathVariable UUID accountId) {
        ResponseEntity<byte[]> login = ServiceRelay.relay(authServer
                .post()
                .uri("/api/v1/admin/accounts/{id}/unblock", accountId)
                .header(HttpHeaders.AUTHORIZATION, authorization));
        if (!login.getStatusCode().is2xxSuccessful()) return login;
        return ServiceRelay.relay(matdagong
                .post()
                .uri("/api/v1/admin/users/{id}/unblock", accountId)
                .header(HttpHeaders.AUTHORIZATION, authorization));
    }
}
