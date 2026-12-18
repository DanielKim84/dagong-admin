package com.dagong.admin.security;

import com.dagong.admin.web.ServiceClients;
import java.time.Duration;
import java.util.List;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.oauth2.server.resource.authentication.JwtGrantedAuthoritiesConverter;
import org.springframework.security.oauth2.server.resource.web.authentication.BearerTokenAuthenticationFilter;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.web.client.RestClient;

/**
 * 관리자 API(/api/v1/**)는 공통 인증 서버가 관리자 화면 client에 발급하고 roles 클레임에 ADMIN이 있는 토큰만 받습니다.
 * 권한이 없으면 403이라 화면은 "관리자 권한이 없어요"를 보여 줍니다. 그 밖의 주소는 상태 확인만 엽니다. 서명을 확인한 뒤에는
 * AdminSessionFilter가 아직 로그인 중인지 인증 서버에 묻습니다(서명 확인 전에 묻지 않도록 같은 보안 필터 줄 안에 둠).
 */
@Configuration
public class SecurityConfig {
    static final String WRONG_AUDIENCE = "관리자 화면용으로 발급된 토큰이 아닙니다.";

    @Bean
    JwtDecoder adminJwtDecoder(
            @Value("${dagong.auth.issuer}") String issuer, @Value("${dagong.auth.client-id}") String clientId) {
        NimbusJwtDecoder decoder = NimbusJwtDecoder.withJwkSetUri(issuer + "/oauth2/jwks")
                .jwsAlgorithm(SignatureAlgorithm.RS256)
                .build();
        decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
                JwtValidators.createDefaultWithIssuer(issuer), audienceValidator(clientId)));
        return decoder;
    }

    @Bean
    SecurityFilterChain adminApiSecurity(
            HttpSecurity http,
            @Qualifier(ServiceClients.AUTH_SERVER) RestClient authServer,
            @Value("${dagong.auth.session-check-cache}") Duration sessionCheckCache)
            throws Exception {
        http.csrf(csrf -> csrf.disable())
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth.requestMatchers("/actuator/health", "/actuator/info", "/error")
                        .permitAll()
                        .requestMatchers("/api/v1/**")
                        .hasRole("ADMIN")
                        .anyRequest()
                        .denyAll())
                .oauth2ResourceServer(
                        resourceServer -> resourceServer.jwt(jwt -> jwt.jwtAuthenticationConverter(rolesConverter())))
                // 빈으로 등록하지 않고 여기서만 만듭니다(빈이면 서블릿 필터로도 따로 걸려 서명 확인보다 먼저 돎).
                .addFilterAfter(
                        new AdminSessionFilter(authServer, sessionCheckCache), BearerTokenAuthenticationFilter.class);
        return http.build();
    }

    /** 공통 인증 서버가 넣은 roles 클레임(ADMIN, SUPER_TASTER)을 ROLE_ 권한으로 읽습니다. */
    static JwtAuthenticationConverter rolesConverter() {
        JwtGrantedAuthoritiesConverter roles = new JwtGrantedAuthoritiesConverter();
        roles.setAuthoritiesClaimName("roles");
        roles.setAuthorityPrefix("ROLE_");
        JwtAuthenticationConverter converter = new JwtAuthenticationConverter();
        converter.setJwtGrantedAuthoritiesConverter(roles);
        return converter;
    }

    /** 같은 인증 서버가 맛다공 앱 등 다른 client에 발급한 토큰으로 관리자 API를 부르지 못하게 합니다. */
    static OAuth2TokenValidator<Jwt> audienceValidator(String clientId) {
        return jwt -> {
            List<String> audience = jwt.getAudience();
            return audience != null && audience.contains(clientId)
                    ? OAuth2TokenValidatorResult.success()
                    : OAuth2TokenValidatorResult.failure(new OAuth2Error("invalid_token", WRONG_AUDIENCE, null));
        };
    }
}
