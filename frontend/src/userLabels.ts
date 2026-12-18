/** 사용자 관리·사용자 현황이 같이 쓰는 이름표입니다. */

/** 마지막으로 쓴 기기입니다. 맛다공 UserActivityRecorder.DeviceKind와 같은 값입니다. */
export type DeviceKind = "ANDROID" | "IOS" | "PC";

/** 기기 이름입니다(관리자 시안). */
export const DEVICE_LABELS: Record<DeviceKind, string> = { ANDROID: "안드로이드", IOS: "아이폰", PC: "PC 웹" };

/**
 * 로그인 방법 이름입니다. 열쇠는 dagong-auth social_identities.provider_cd이고, 이름은 맛다공 앱 models/loginProviders와
 * 같습니다. 모르는 코드는 그대로 보여 줍니다.
 */
const LOGIN_PROVIDER_LABELS: Record<string, string> = { KAKAO: "카카오", NAVER: "네이버" };

/** "카카오·네이버"처럼 로그인 방법을 잇습니다(맛다공 앱 설정의 연결된 계정과 같은 표기). */
export function loginProvidersLabel(codes: readonly string[]): string {
  return codes.map((code) => LOGIN_PROVIDER_LABELS[code] ?? code).join("·");
}
