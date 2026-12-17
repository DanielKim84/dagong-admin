import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { beginSignIn, completeSignIn, readAccessToken } from "./auth";
import "./styles.css";

const root = createRoot(document.getElementById("root")!);

function showMessage(message: string): void {
  root.render(
    <div className="a-gate">
      <img src="/assets/brand/brand-logo.png" alt="dagong" />
      <p>{message}</p>
      <button className="btn pri" type="button" onClick={() => void beginSignIn()}>
        다시 로그인
      </button>
    </div>,
  );
}

/** 공통 로그인에서 돌아왔으면 토큰을 받고, 토큰이 없으면 로그인부터 받은 뒤 관리자 화면을 엽니다. */
async function start(): Promise<void> {
  try {
    if (window.location.pathname === "/auth/callback") await completeSignIn();
    if (!readAccessToken()) {
      await beginSignIn();
      return;
    }
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  } catch (error) {
    showMessage(error instanceof Error ? error.message : "관리자 화면을 열지 못했어요.");
  }
}

void start();
