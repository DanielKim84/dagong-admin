/**
 * 공통 로그인(dagong-auth, OAuth 2 + PKCE)으로 관리자 화면에 들어오고 나가는 일을 맡습니다. 맛다공 화면(app/signIn.ts)과 같은
 * 방식이고 client만 관리자 화면용(dagong-admin-web)입니다. 토큰과 PKCE 값은 이 탭(sessionStorage)에만 둡니다.
 */
const AUTHORIZATION_SERVER = import.meta.env.VITE_AUTH_SERVER_URL ?? "http://localhost:4840";
const CLIENT_ID = import.meta.env.VITE_AUTH_CLIENT_ID ?? "dagong-admin-web";
const REDIRECT_URI = `${window.location.origin}/auth/callback`;

const KEYS = {
  state: "dagong-admin.oauth-state",
  verifier: "dagong-admin.pkce-verifier",
  token: "dagong-admin.access-token",
  expiry: "dagong-admin.token-expiry",
  returnHash: "dagong-admin.return-hash",
} as const;
// 로그인 뒤 돌아갈 주소는 화면 안 해시 경로(#메뉴)만 허용해 외부 주소로 이동하지 않게 합니다.
const SAFE_RETURN_HASH = /^#[a-z-]+$/;
// 요청이 서버에 닿는 사이에 만료되지 않도록 만료 직전의 토큰은 이미 만료된 것으로 봅니다.
const EXPIRY_SKEW_MS = 10_000;

function base64Url(bytes: Uint8Array): string {
  let binary = "";
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** 쓸 수 있는 관리자 토큰입니다. 없거나 만료(직전)면 null입니다. */
export function readAccessToken(): string | null {
  const token = sessionStorage.getItem(KEYS.token);
  const expiry = Number(sessionStorage.getItem(KEYS.expiry));
  return token && expiry - EXPIRY_SKEW_MS > Date.now() ? token : null;
}

/** 지금 보던 메뉴를 기억하고 공통 로그인 화면으로 보냅니다. 돌아오면 completeSignIn이 이어 받습니다. */
export async function beginSignIn(): Promise<void> {
  const verifier = base64Url(crypto.getRandomValues(new Uint8Array(32)));
  const state = base64Url(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = base64Url(
    new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))),
  );
  sessionStorage.setItem(KEYS.state, state);
  sessionStorage.setItem(KEYS.verifier, verifier);
  if (SAFE_RETURN_HASH.test(window.location.hash)) sessionStorage.setItem(KEYS.returnHash, window.location.hash);

  const authorizationUrl = new URL("/oauth2/authorize", AUTHORIZATION_SERVER);
  authorizationUrl.search = new URLSearchParams({
    response_type: "code",
    client_id: CLIENT_ID,
    redirect_uri: REDIRECT_URI,
    scope: "openid profile",
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
  }).toString();
  window.location.assign(authorizationUrl.toString());
}

/** 인증 서버 콜백(/auth/callback)의 인가 코드를 토큰으로 바꾸고, 로그인 전에 보던 메뉴로 돌아갑니다. */
export async function completeSignIn(): Promise<void> {
  const callback = new URL(window.location.href);
  const code = callback.searchParams.get("code");
  const returnedState = callback.searchParams.get("state");
  const verifier = sessionStorage.getItem(KEYS.verifier);
  if (callback.searchParams.has("error")) throw new Error("공통 계정 인증이 끝나지 않았어요. 다시 시도해 주세요.");
  if (!code || !returnedState || returnedState !== sessionStorage.getItem(KEYS.state) || !verifier) {
    throw new Error("로그인 응답을 확인할 수 없어요. 다시 시도해 주세요.");
  }

  const response = await fetch("/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: CLIENT_ID,
      redirect_uri: REDIRECT_URI,
      code,
      code_verifier: verifier,
    }),
  });
  const token: unknown = response.ok ? await response.json() : null;
  if (
    !token ||
    typeof token !== "object" ||
    !("access_token" in token) ||
    typeof token.access_token !== "string" ||
    !("expires_in" in token) ||
    typeof token.expires_in !== "number"
  ) {
    throw new Error("로그인 정보를 확인하지 못했어요. 다시 시도해 주세요.");
  }
  sessionStorage.setItem(KEYS.token, token.access_token);
  sessionStorage.setItem(KEYS.expiry, String(Date.now() + token.expires_in * 1000));
  sessionStorage.removeItem(KEYS.state);
  sessionStorage.removeItem(KEYS.verifier);
  const returnHash = sessionStorage.getItem(KEYS.returnHash) ?? "";
  sessionStorage.removeItem(KEYS.returnHash);
  // 인가 코드가 주소창과 새로고침 기록에 남지 않도록 정리합니다.
  window.history.replaceState(null, "", `/${SAFE_RETURN_HASH.test(returnHash) ? returnHash : ""}`);
}

function clearToken(): void {
  sessionStorage.removeItem(KEYS.token);
  sessionStorage.removeItem(KEYS.expiry);
}

/** 공통 로그인 세션을 끊습니다. 서버에 닿지 못해도 이 탭의 로그인은 지우고 다시 시작합니다. */
async function clearServerSession(): Promise<void> {
  try {
    await fetch("/auth-api/auth/session/clear", { method: "POST" });
  } catch {
    // 아래에서 로그인을 다시 시작합니다.
  }
}

/** 토큰이 만료되거나 거부되면 같은 메뉴로 돌아오도록 로그인을 다시 받습니다. */
export async function restartSignIn(): Promise<void> {
  clearToken();
  await beginSignIn();
}

/** 로그아웃: 토큰과 공통 로그인 세션을 지우고, 다른 계정으로 들어올 수 있게 로그인 화면부터 다시 엽니다. */
export async function logout(): Promise<void> {
  clearToken();
  sessionStorage.removeItem(KEYS.returnHash);
  await clearServerSession();
  await beginSignIn();
}
