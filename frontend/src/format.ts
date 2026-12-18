/** 관리자 화면 여러 메뉴가 같이 쓰는 숫자·시각 표시입니다. */
export const NUMBER = new Intl.NumberFormat("ko-KR");

/** "방금", "12분 전", "3시간 전", "2일 전"처럼 지금부터 얼마나 지났는지입니다. 30일이 넘으면 "12월 3일"처럼 날짜로 씁니다. */
export function timeAgo(iso: string, now = Date.now()): string {
  const minutes = Math.floor((now - Date.parse(iso)) / 60_000);
  if (minutes < 1) return "방금";
  if (minutes < 60) return `${minutes}분 전`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}시간 전`;
  const days = Math.floor(hours / 24);
  if (days <= 30) return `${days}일 전`;
  const date = new Date(iso);
  return `${date.getMonth() + 1}월 ${date.getDate()}일`;
}

/** "오늘", "5일 전"입니다. 하루가 안 된 일은 "오늘"로 씁니다. 태그 요청·가게 제보의 처음 요청 때에 씁니다(시안). */
export function daysAgo(iso: string): string {
  const ago = timeAgo(iso);
  return ago.endsWith("분 전") || ago.endsWith("시간 전") || ago === "방금" ? "오늘" : ago;
}

/** "3시간 전에 가림"처럼 뒤에 "에"를 붙일 때 씁니다. "방금"에는 붙이지 않습니다. */
export function timeAgoAt(iso: string): string {
  const ago = timeAgo(iso);
  return ago === "방금" ? ago : `${ago}에`;
}

/** 이름 뒤 "이/가"입니다. 마지막 글자에 받침이 있으면 "이"(김다공이), 없으면 "가"(우디가)입니다. */
export function subjectParticle(name: string): string {
  const code = name.charCodeAt(name.length - 1) - 0xac00;
  if (code < 0 || code > 11171) return "이";
  return code % 28 === 0 ? "가" : "이";
}

/** "오늘", "어제", "12월 14일"처럼 날짜만 씁니다. 맛객 신고·이의 신청 목록의 신고·신청 날짜에 씁니다. */
export function dayLabel(iso: string, now = new Date()): string {
  const date = new Date(iso);
  const days = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);
  if (days === 0) return "오늘";
  if (days === 1) return "어제";
  return `${date.getMonth() + 1}월 ${date.getDate()}일`;
}

/** "오늘 10:12", "어제 21:40", "12월 14일"입니다. 이틀 넘게 지난 일은 시각을 빼고 날짜만 씁니다. */
export function dayTimeLabel(iso: string, now = new Date()): string {
  const day = dayLabel(iso, now);
  if (day !== "오늘" && day !== "어제") return day;
  const date = new Date(iso);
  return `${day} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

/**
 * "오늘 가입", "가입 12일", "가입 3개월", "가입 2년"입니다(관리자 시안 사용자 관리 목록). 맛객 신고·사용자 관리가 같이 씁니다.
 * 한 달은 30일, 한 해는 365일로 셉니다.
 */
export function joinedLabel(joinedAt: string, now = Date.now()): string {
  const days = Math.floor((now - Date.parse(joinedAt)) / 86_400_000);
  if (days < 1) return "오늘 가입";
  if (days < 30) return `가입 ${NUMBER.format(days)}일`;
  if (days < 365) return `가입 ${NUMBER.format(Math.floor(days / 30))}개월`;
  return `가입 ${NUMBER.format(Math.floor(days / 365))}년`;
}

/** "12월 4일"처럼 달·날만 씁니다. 올해가 아니면 "2025년 12월 4일"입니다. */
export function dateLabel(iso: string, now = new Date()): string {
  const date = new Date(iso);
  const day = `${date.getMonth() + 1}월 ${date.getDate()}일`;
  return date.getFullYear() === now.getFullYear() ? day : `${date.getFullYear()}년 ${day}`;
}

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}
