/**
 * 왼쪽 메뉴입니다. 순서·묶음·아이콘은 관리자 시안(2026-12-16 확정)과 같습니다. countKey가 있는 메뉴는 서비스 서버의
 * "처리할 것" 수(맛다공 AdminSummaryController)를 옆에 보여 주고, isComingSoon이면 누를 수 없게 흐리게 "준비 중"으로 둡니다.
 */
export type MenuKey =
  | "stats"
  | "photos"
  | "reports"
  | "appeals"
  | "tags"
  | "places"
  | "users"
  | "tagadmin"
  | "settings"
  | "points";

export type Summary = Partial<Record<"photos" | "tasterReports" | "appeals" | "tagRequests" | "placeReports", number>>;

export type Menu = {
  key: MenuKey;
  label: string;
  icon: string;
  group: "top" | "check" | "manage";
  countKey?: keyof Summary;
  /** 숫자를 진한 색(바로 볼 것) 대신 흐린 색으로 보여 줄지. 태그 요청·가게 제보는 급하지 않습니다. */
  isSoftCount?: boolean;
  isComingSoon?: boolean;
};

export const MENUS: readonly Menu[] = [
  { key: "stats", label: "사용자 현황", icon: "◔", group: "top" },
  { key: "photos", label: "사진", icon: "▣", group: "check", countKey: "photos" },
  { key: "reports", label: "맛객 신고", icon: "!", group: "check", countKey: "tasterReports" },
  { key: "appeals", label: "이의 신청", icon: "?", group: "check", countKey: "appeals" },
  {
    key: "tags",
    label: "태그 요청",
    icon: "#",
    group: "check",
    countKey: "tagRequests",
    isSoftCount: true,
  },
  {
    key: "places",
    label: "가게 제보",
    icon: "⌂",
    group: "check",
    countKey: "placeReports",
    isSoftCount: true,
  },
  { key: "users", label: "사용자 관리", icon: "☺", group: "manage" },
  { key: "tagadmin", label: "태그 관리", icon: "≡", group: "manage" },
  // 신고·피하고 싶은 조건 기준, 운영자 정보, 구독 상품, 약관처럼 운영하며 바꾸는 값을 모읍니다(2026-12-17 사용자 요청, 시안 밖 메뉴).
  { key: "settings", label: "운영 설정", icon: "⚙", group: "manage" },
  // 포인트 서버(4841)를 만들 때 지갑·지급/회수·내역·교환 신청 화면을 붙입니다(dagong-matdagong docs/roadmap.md).
  { key: "points", label: "포인트", icon: "P", group: "manage", isComingSoon: true },
];

export const GROUP_LABELS = { check: "확인할 것", manage: "관리" } as const;

/** 주소의 #메뉴를 읽습니다. 모르는 값이면 첫 메뉴(사용자 현황)입니다. */
export function menuFromHash(hash: string): MenuKey {
  const key = hash.replace(/^#/, "");
  return MENUS.find((menu) => menu.key === key)?.key ?? "stats";
}
