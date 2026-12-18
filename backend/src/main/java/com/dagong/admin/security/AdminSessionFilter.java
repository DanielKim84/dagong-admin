package com.dagong.admin.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.util.HexFormat;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.NestedExceptionUtils;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * 관리자 API 요청을 처리하기 전에 그 토큰이 아직 로그인 중이고 계정이 막히지 않았는지 공통 인증 서버(/api/v1/admin/session)에
 * 묻습니다. 토큰 검증(SecurityConfig)은 서명·audience·권한만 보므로, 로그아웃·계정 막기·관리자 권한 빼기로 끝난 토큰은 여기서
 * 401로 막습니다.
 *
 * <p>SecurityConfig가 이 필터를 토큰 서명 확인(BearerTokenAuthenticationFilter) 바로 뒤에 둡니다. 서명·발급자·audience가 맞는
 * 토큰(JwtAuthenticationToken)만 인증 서버에 묻고 답을 기억하므로, 아무 글자나 붙인 Bearer 요청으로는 인증 서버 호출도 기억
 * 칸도 생기지 않습니다(기억 칸 수는 실제 관리자 로그인 수만큼).
 *
 * <p>맛다공 서버의 ActiveLoginFilter와 같은 방식으로 답을 토큰별로 잠깐(기본 30초) 기억합니다. 다만 관리자는 권한이 큰 화면이라
 * 인증 서버에 닿지 못하면 통과시키지 않고 503으로 답합니다.
 */
public class AdminSessionFilter extends OncePerRequestFilter {
    private static final Logger log = LoggerFactory.getLogger(AdminSessionFilter.class);
    /** 기억해 둔 답이 이만큼 쌓이면 만료된 것을 정리합니다. */
    private static final int CLEANUP_SIZE = 1_000;

    private final RestClient authServer;
    private final Duration cacheTtl;
    private final Map<String, CachedCheck> checks = new ConcurrentHashMap<>();

    /** authServer는 ServiceClients의 인증 서버 클라이언트입니다(응답을 5초 넘게 기다리면 503). */
    AdminSessionFilter(RestClient authServer, Duration cacheTtl) {
        this.authServer = authServer;
        this.cacheTtl = cacheTtl;
    }

    /** 서명 확인을 통과한 관리자 API 요청만 묻습니다. 토큰이 없거나 틀린 요청은 SecurityConfig가 401로 막습니다. */
    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !request.getRequestURI().startsWith("/api/v1/") || verifiedToken() == null;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String token = verifiedToken();
        long now = System.currentTimeMillis();
        String key = tokenKey(token);
        CachedCheck cached = checks.get(key);
        boolean active;
        if (cached != null && cached.expiresAt() > now) {
            active = cached.active();
        } else {
            if (checks.size() > CLEANUP_SIZE) checks.values().removeIf(check -> check.expiresAt() <= now);
            try {
                authServer
                        .get()
                        .uri("/api/v1/admin/session")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .retrieve()
                        .toBodilessEntity();
                active = true;
            } catch (HttpClientErrorException.Forbidden exception) {
                // 관리자 권한이 없는 토큰입니다. SecurityConfig가 같은 토큰을 403으로 막도록 넘겨, 화면이 권한 없음 안내를 보여 줍니다.
                active = true;
            } catch (HttpClientErrorException.Unauthorized exception) {
                active = false;
            } catch (RestClientException exception) {
                log.warn(
                        "관리자 로그인 확인을 하지 못해 요청을 막습니다: {}",
                        NestedExceptionUtils.getMostSpecificCause(exception)
                                .getClass()
                                .getSimpleName());
                response.setStatus(HttpStatus.SERVICE_UNAVAILABLE.value());
                return;
            }
            checks.put(key, new CachedCheck(active, now + cacheTtl.toMillis()));
        }
        if (active) {
            chain.doFilter(request, response);
            return;
        }
        response.setStatus(HttpStatus.UNAUTHORIZED.value());
    }

    /** 서명 확인을 통과한 토큰 값입니다. 아직 확인 전이거나 토큰 없이 들어온 요청이면 null입니다. */
    private static String verifiedToken() {
        return SecurityContextHolder.getContext().getAuthentication() instanceof JwtAuthenticationToken jwt
                ? jwt.getToken().getTokenValue()
                : null;
    }

    /** 원래 토큰 대신 해시를 열쇠로 써 메모리에 토큰을 그대로 두지 않습니다. */
    private static String tokenKey(String token) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException(exception);
        }
    }

    private record CachedCheck(boolean active, long expiresAt) {}
}
