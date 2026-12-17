import { useCallback, useEffect, useRef, useState } from "react";
import { apiRequest } from "./api";
import { NUMBER, dayTimeLabel } from "./format";

/**
 * 확인 메뉴(맛객 신고·이의 신청·태그 요청·가게 제보)가 같이 쓰는 목록 자료형과 부품입니다. 목록 서버 모양은 맛다공 AdminPage이고,
 * 신고 자료형은 AdminTasterReportController입니다.
 */

/** 맛객 신고 이유입니다. 맛다공 ReportModels.ReportReason과 같은 값입니다. */
export type ReportReason =
  | "ILLEGAL_PHOTO"
  | "ADVERTISING"
  | "ABUSIVE"
  | "DEFAMATION"
  | "IMPERSONATION"
  | "SPAM"
  | "OTHER";

/** 관리자 화면에 쓰는 짧은 이름입니다. 맛다공 앱 models/community.ts TASTER_REPORT_REASONS의 short와 같은 이름입니다. */
export const REASON_LABELS: Record<ReportReason, string> = {
  ILLEGAL_PHOTO: "불법·음란 사진",
  ADVERTISING: "광고",
  ABUSIVE: "욕설",
  DEFAMATION: "비방",
  IMPERSONATION: "사칭",
  SPAM: "도배",
  OTHER: "기타",
};

export type ReasonCount = { reason: ReportReason; count: number };

/**
 * 받은 신고 한 건입니다. reporterNo는 이 맛객의 신고 안에서만 쓰는 신고한 사람 번호로, 같은 사람의 신고를 한 명으로 세는 데
 * 씁니다(가림은 신고한 사람 수로 정함). status는 PENDING(확인 전)·ACTIONED(신고 맞음)·DISMISSED(지움)입니다.
 */
export type ReportItem = {
  reportId: string;
  reason: ReportReason;
  memo: string | null;
  placeId: string | null;
  placeName: string | null;
  reportedAt: string;
  status: "PENDING" | "ACTIONED" | "DISMISSED";
  reporterNo: number;
};

/**
 * 목록 한 묶음입니다(맛다공 AdminPage). lastPosition은 다음 묶음을 부를 때 그대로 보냅니다. counts는 위쪽 칩마다의 전체 수이고,
 * 처리한 칩의 수는 찾는 글자에 맞는 수입니다. pageSize는 한 번에 불러오는 줄 수입니다.
 */
export type ListPage<T, S extends string = string> = {
  items: T[];
  lastPosition: string | null;
  hasMore: boolean;
  counts: Record<S, number>;
  pageSize: number;
};

/** 맛객 신고·이의 신청의 칩입니다. 태그 요청·가게 제보는 처리한 칩이 둘이라 따로 둡니다. */
export type ListStatus = "OPEN" | "DONE";

/** 처리한 줄을 목록에서 빼고 칩 수를 from에서 to로 하나 옮깁니다(서버를 다시 읽지 않고 바로 맞춤). */
export function withoutRow<T, S extends string>(
  page: ListPage<T, S> | null,
  isRemoved: (row: T) => boolean,
  from: S,
  to: S,
): ListPage<T, S> | null {
  if (!page) return page;
  return {
    ...page,
    items: page.items.filter((row) => !isRemoved(row)),
    counts: { ...page.counts, [from]: page.counts[from] - 1, [to]: page.counts[to] + 1 },
  };
}

/** "신고 5명 · 광고 4, 기타 1"의 뒷부분입니다. 불법·음란 사진 한 가지면 수를 빼고 이름만 씁니다(시안). */
export function reasonSummary(reasons: ReasonCount[]): string {
  if (reasons.length === 1 && reasons[0].reason === "ILLEGAL_PHOTO") return REASON_LABELS.ILLEGAL_PHOTO;
  return reasons.map((item) => `${REASON_LABELS[item.reason]} ${NUMBER.format(item.count)}`).join(", ");
}

/** 신고한 사람 수입니다. 가림 기준(운영 설정의 자동 가림 인원)과 같은 셈입니다. */
export function reporterCount(reports: ReportItem[]): number {
  return new Set(reports.map((report) => report.reporterNo)).size;
}

export function errorText(failure: unknown, fallback: string): string {
  return failure instanceof Error ? failure.message : fallback;
}

/** 프로필 사진입니다. 사진이 없는 맛객은 앱의 기본 캐릭터 대신 다공 심벌을 보여 줍니다. */
export function Avatar({ url }: { url: string | null }) {
  return <img className="av" src={url ?? "/assets/brand/brand-symbol.png"} alt="" />;
}

/**
 * 칩 하나의 목록을 불러옵니다. 처리할 칩(openStatus)은 먼저 온 것부터, 처리한 칩은 최근 것부터 오고 query로 찾습니다(처리한
 * 칩에서만 보냄). 처리한 사람 이름은 dagong-auth 계정 이름으로 바꿔 둡니다.
 */
export function usePagedList<T, S extends string>(
  api: string,
  status: S,
  openStatus: S,
  query: string,
  adminIdOf: (row: T) => string | null,
) {
  const [page, setPage] = useState<ListPage<T, S> | null>(null);
  const [adminNames, setAdminNames] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const adminIdRef = useRef(adminIdOf);
  adminIdRef.current = adminIdOf;
  // 칸을 바꾸면 목록은 비우고 새로 읽지만, 위쪽 칩 수는 읽는 동안에도 마지막 값을 보여 줍니다(빈 칩이 깜빡이지 않게).
  const [counts, setCounts] = useState<Record<S, number> | null>(null);
  useEffect(() => {
    if (page) setCounts(page.counts);
  }, [page]);

  const load = useCallback(
    async (cursor: string | null) => {
      setIsLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({ status });
        if (cursor) params.set("cursor", cursor);
        if (status !== openStatus && query.trim()) params.set("q", query.trim());
        const next = await apiRequest<ListPage<T, S>>(`${api}?${params}`, {}, "목록을 불러오지 못했어요.");
        setPage((previous) => (cursor && previous ? { ...next, items: [...previous.items, ...next.items] } : next));
        const adminIds = [...new Set(next.items.flatMap((row) => adminIdRef.current(row) ?? []))];
        if (adminIds.length > 0) {
          const names = await apiRequest<Record<string, string>>(`/api/v1/accounts/names?ids=${adminIds.join(",")}`);
          setAdminNames((previous) => ({ ...previous, ...names }));
        }
      } catch (failure) {
        setError(errorText(failure, "목록을 불러오지 못했어요."));
      } finally {
        setIsLoading(false);
      }
    },
    [api, status, openStatus, query],
  );

  return { page, setPage, counts, adminNames, isLoading, error, setError, load };
}

/** 처리한 목록의 찾기 칸입니다(기본은 닉네임). 글자를 멈추고 0.3초 뒤에 찾습니다. */
export function SearchBox({
  onSearch,
  placeholder = "닉네임으로 찾기",
}: {
  onSearch: (query: string) => void;
  placeholder?: string;
}) {
  const [text, setText] = useState("");
  const onSearchRef = useRef(onSearch);
  onSearchRef.current = onSearch;
  useEffect(() => {
    const timer = window.setTimeout(() => onSearchRef.current(text), 300);
    return () => window.clearTimeout(timer);
  }, [text]);
  return (
    <label className="search">
      ⌕
      <input value={text} placeholder={placeholder} onChange={(event) => setText(event.target.value)} />
    </label>
  );
}

/** 목록 아래 "더 보기"와 본 수입니다. */
export function MoreBar({
  page,
  shown,
  total,
  isLoading,
  onMore,
}: {
  page: { hasMore: boolean; pageSize: number };
  shown: number;
  total: number;
  isLoading: boolean;
  onMore: () => void;
}) {
  if (shown === 0) return null;
  return (
    <div className="more">
      {page.hasMore && (
        <button className="btn" type="button" disabled={isLoading} onClick={onMore}>
          더 보기
        </button>
      )}
      <span>
        {NUMBER.format(total)}건 중 {NUMBER.format(shown)}건을 봤어요 · {NUMBER.format(page.pageSize)}건씩 불러와요
      </span>
    </div>
  );
}

/** 서버(원격 DB)가 답하는 동안 목록·오른쪽 칸 자리에 보이는 안내입니다. */
export function Loading() {
  return <p className="a-empty">불러오는 중…</p>;
}

/** 받은 신고 한 줄의 글입니다. 신고한 사람은 보여 주지 않고 이유·설명·가게·때만 씁니다. */
export function ReportMemo({ report, note }: { report: ReportItem; note?: string }) {
  const where = report.placeId ? `신고한 가게 · ${report.placeName ?? "지워진 가게"}` : "가게 고르지 않음";
  return (
    <div className="memo">
      {report.memo?.trim() || "설명 없음"}
      <small>
        {where} · {dayTimeLabel(report.reportedAt)}
        {note && ` · ${note}`}
      </small>
    </div>
  );
}
