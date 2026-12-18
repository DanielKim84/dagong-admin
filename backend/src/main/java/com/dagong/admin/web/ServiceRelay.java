package com.dagong.admin.web;

import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.NestedExceptionUtils;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

/**
 * 인증 서버·서비스 서버의 응답(오류 포함)을 상태·본문·형식 그대로 관리자 화면에 돌려줍니다. 오류 본문은 각 서버의 한국어
 * ProblemDetail이라 화면이 detail을 그대로 보여 줍니다. 서버에 닿지 못하면 502와 한국어 안내를 줍니다.
 */
@RestControllerAdvice
public class ServiceRelay {
    private static final Logger log = LoggerFactory.getLogger(ServiceRelay.class);

    static ResponseEntity<byte[]> relay(RestClient.RequestHeadersSpec<?> spec) {
        try {
            return spec.exchange((request, response) -> {
                ResponseEntity.BodyBuilder builder = ResponseEntity.status(response.getStatusCode());
                if (response.getHeaders().getContentType() != null) {
                    builder.contentType(response.getHeaders().getContentType());
                }
                return builder.body(response.getBody().readAllBytes());
            });
        } catch (RestClientException exception) {
            throw new UnreachableServiceException(exception);
        }
    }

    @ExceptionHandler(UnreachableServiceException.class)
    ProblemDetail unreachable(UnreachableServiceException exception, HttpServletRequest request) {
        // 화면에는 한 줄 안내만 보이므로, 왜 닿지 못했는지(연결 거부·시간 초과 등)는 서버 기록에 남깁니다. 원인 예외 문구에는
        // 질의까지 붙은 요청 주소(이메일 찾기 글자 등)가 들어가므로, 예외 종류와 질의를 뺀 관리자 서버 경로만 남깁니다.
        Throwable cause = exception.getCause();
        log.warn(
                "서비스 서버에 닿지 못함: {} {} ({} / {})",
                request.getMethod(),
                request.getRequestURI(),
                cause.getClass().getSimpleName(),
                NestedExceptionUtils.getMostSpecificCause(cause).getClass().getSimpleName());
        return ProblemDetail.forStatusAndDetail(HttpStatus.BAD_GATEWAY, "서비스 서버에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.");
    }

    static class UnreachableServiceException extends RuntimeException {
        UnreachableServiceException(Throwable cause) {
            super(cause);
        }
    }
}
