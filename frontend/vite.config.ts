import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    // 관리자 화면은 5842에서 제공하고, 요청은 관리자 서버(4842)·인증 서버(4840)·맛다공 사진(4845)으로 전달합니다.
    port: 5842,
    strictPort: true,
    proxy: {
      // 관리자 API는 관리자 서버 하나가 받아 각 서비스 서버로 전달합니다.
      "/api": "http://localhost:4842",
      // 사진은 맛다공 서버의 공개 사진 주소를 그대로 엽니다(맛다공 화면과 같은 주소).
      "/media": "http://localhost:4845",
      // Authorization Code 교환은 브라우저와 같은 origin으로 요청해 개발 환경의 CORS를 피합니다.
      "/oauth2": "http://localhost:4840",
      // 로그아웃 때 공통 로그인 세션을 끊습니다(맛다공 화면과 같은 /auth/session/clear).
      "/auth-api": {
        target: "http://localhost:4840",
        rewrite: (path) => path.replace(/^\/auth-api/, ""),
      },
    },
  },
});
