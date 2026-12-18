package com.dagong.admin.web;

import jakarta.servlet.http.HttpServletRequest;
import java.net.URI;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

/**
 * 관리자 화면의 서비스별 요청을 그 서비스 서버의 관리자 API로 그대로 전달합니다. 예: /api/v1/matdagong/summary →
 * 맛다공 서버 /api/v1/admin/summary. 관리자 토큰을 그대로 넘기고, 서비스 서버도 같은 기준(관리자 client·ADMIN)으로 다시 확인합니다.
 * 무엇을 바꿨는지와 누가 처리했는지는 서비스 서버가 처리한 일과 함께 자기 DB에 남깁니다.
 */
@RestController
public class ServiceProxyController {
    static final String MATDAGONG_PREFIX = "/api/v1/matdagong";

    private final RestClient matdagong;
    private final String matdagongUrl;

    public ServiceProxyController(
            @Qualifier(ServiceClients.MATDAGONG_SERVER) RestClient matdagong,
            @Value("${dagong.services.matdagong-url}") String matdagongUrl) {
        this.matdagong = matdagong;
        this.matdagongUrl = matdagongUrl;
    }

    @RequestMapping(MATDAGONG_PREFIX + "/**")
    public ResponseEntity<byte[]> matdagong(HttpServletRequest request, @RequestBody(required = false) byte[] body) {
        return ServiceRelay.relay(forward(matdagong, matdagongUrl, request, MATDAGONG_PREFIX, body));
    }

    /**
     * 요청 방법·경로·검색 조건·본문을 그대로 서비스 서버 /api/v1/admin 아래로 옮깁니다. 검색 조건은 브라우저가 이미 인코딩한
     * 그대로 넘깁니다(문자열 주소로 넘기면 RestClient가 %를 한 번 더 인코딩해 사진 목록 위치 같은 값이 깨짐).
     */
    static RestClient.RequestHeadersSpec<?> forward(
            RestClient service, String serviceUrl, HttpServletRequest request, String prefix, byte[] body) {
        String path = request.getRequestURI().substring(prefix.length());
        // 다른 주소로 빠져나가지 않도록 관리자 API 아래 경로만 전달합니다.
        if (!path.startsWith("/") || path.contains("..") || path.contains("//") || path.contains("%")) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }
        String query = request.getQueryString();
        URI target;
        try {
            target = URI.create(serviceUrl + "/api/v1/admin" + path + (query == null ? "" : "?" + query));
        } catch (IllegalArgumentException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "요청 주소를 확인해 주세요.");
        }
        RestClient.RequestBodySpec spec = service.method(HttpMethod.valueOf(request.getMethod()))
                .uri(target)
                .header(HttpHeaders.AUTHORIZATION, request.getHeader(HttpHeaders.AUTHORIZATION));
        if (body != null && body.length > 0) {
            spec.header(HttpHeaders.CONTENT_TYPE, request.getContentType()).body(body);
        }
        return spec;
    }
}
