package com.dagong.admin.web;

import static org.assertj.core.api.Assertions.assertThat;

import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

/** 프록시가 쓰는 RestClient가 실제 연결에서 화면이 보내는 요청 방법을 모두 넘기는지 확인합니다(태그 관리는 PATCH·PUT·DELETE). */
class RestClientsTest {
    @Test
    void PATCH_PUT_DELETE도_실제_연결로_보낸다() throws Exception {
        List<String> received = new ArrayList<>();
        HttpServer server = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
        server.createContext("/", exchange -> {
            received.add(exchange.getRequestMethod() + " "
                    + new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            exchange.sendResponseHeaders(204, -1);
            exchange.close();
        });
        server.start();
        try {
            var client = RestClients.create(
                    "http://localhost:" + server.getAddress().getPort(), Duration.ofSeconds(2), Duration.ofSeconds(2));
            client.patch()
                    .uri("/tags/1")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body("{\"hidden\":true}")
                    .retrieve()
                    .toBodilessEntity();
            client.put().uri("/tags/order").retrieve().toBodilessEntity();
            client.delete().uri("/tags/1").retrieve().toBodilessEntity();
        } finally {
            server.stop(0);
        }

        assertThat(received).containsExactly("PATCH {\"hidden\":true}", "PUT ", "DELETE ");
    }
}
