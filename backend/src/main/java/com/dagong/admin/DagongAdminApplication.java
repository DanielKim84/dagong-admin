package com.dagong.admin;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/** 다공 공통 관리자 서버입니다. 맛다공·여다공 관리자 화면(5842)의 요청을 받아 관리자인지 확인하고 각 서비스 서버로 전달합니다. */
@SpringBootApplication
public class DagongAdminApplication {
    public static void main(String[] args) {
        SpringApplication.run(DagongAdminApplication.class, args);
    }
}
