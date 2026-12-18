/** 관리자 서버(4842) 요청의 인증 헤더, JSON 처리, 한국어 오류 문구, 로그인 만료 처리를 한곳에서 맞춥니다. */
import { readAccessToken, restartSignIn } from "./auth";

/** 서버 오류 응답입니다. status 0은 서버에 닿지 못한 경우입니다. */
export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

/** 관리자 권한(ADMIN)이 없는 계정으로 들어온 경우입니다. 화면은 권한 없음 안내를 보여 줍니다. */
export function isForbidden(error: unknown): boolean {
  return error instanceof ApiError && error.status === 403;
}

/**
 * 관리자 서버에 JSON으로 요청합니다. 오류 본문(ProblemDetail)의 detail이 있으면 그 한국어 문구를, 없으면 fallback 문구를 오류로
 * 던집니다.
 */
export async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
  fallback = "요청을 처리하지 못했어요.",
): Promise<T> {
  const response = await authorizedFetch(path, init, fallback);
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

/** 관리자만 볼 수 있는 이미지(가린 사진 원본)를 받아 화면에 쓸 임시 주소로 바꿉니다. 다 쓰면 URL.revokeObjectURL로 풉니다. */
export async function apiImageUrl(path: string): Promise<string> {
  const response = await authorizedFetch(path, {}, "사진을 불러오지 못했어요.");
  return URL.createObjectURL(await response.blob());
}

/** 토큰을 붙여 요청합니다. 토큰이 없거나 401이면 로그인을 다시 시작하고, 실패 응답은 ApiError로 던집니다. */
async function authorizedFetch(path: string, init: RequestInit, fallback: string): Promise<Response> {
  const token = readAccessToken();
  if (!token) {
    await restartSignIn();
    throw new ApiError(401, "로그인 시간이 지나 다시 로그인하고 있어요.");
  }
  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...init.headers,
      },
    });
  } catch {
    throw new ApiError(0, "서버에 연결하지 못했어요. 네트워크 상태를 확인해 주세요.");
  }
  if (response.status === 401) {
    await restartSignIn();
    throw new ApiError(401, "로그인 시간이 지나 다시 로그인하고 있어요.");
  }
  if (!response.ok) {
    const problem: unknown = await response.json().catch(() => null);
    const detail =
      problem && typeof problem === "object" && "detail" in problem && typeof problem.detail === "string"
        ? problem.detail
        : fallback;
    throw new ApiError(response.status, response.status === 403 ? "관리자 권한이 없어요." : detail);
  }
  return response;
}

/** 실패 원인에서 화면에 보일 한국어 문구를 꺼냅니다. ApiError는 서버 문구, 그 밖의 오류는 fallback입니다. */
export function errorText(failure: unknown, fallback: string): string {
  return failure instanceof Error ? failure.message : fallback;
}

/**
 * 처리한 관리자 이름입니다(계정 UUID → 공통 계정 이름). 서비스 DB는 UUID만 남기므로 "처리 끝" 목록·처리 내역이 여기서 묻습니다
 * (관리자 서버 → dagong-auth). 같은 ID는 한 번만 묻고, 물을 것이 없으면 부르지 않습니다.
 */
export async function fetchAdminNames(ids: readonly string[]): Promise<Record<string, string>> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return {};
  return apiRequest<Record<string, string>>(`/api/v1/accounts/names?ids=${unique.join(",")}`);
}
