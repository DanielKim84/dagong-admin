import { useCallback, useEffect, useRef, useState } from "react";
import { apiRequest, errorText, fetchAdminNames } from "./api";
import { NUMBER } from "./format";

/**
 * 목록 메뉴(사진·맛객 신고·이의 신청·태그 요청·가게 제보·사용자 관리)가 같이 쓰는 목록 읽기·찾기 칸·"더 보기" 줄입니다. 목록 서버
 * 모양은 맛다공 AdminPage(사진은 칩 수만 newCount·blockedCount로 따로 옴)입니다.
 */

/** 한 묶음입니다. lastPosition은 다음 묶음을 부를 때 그대로 보내고, pageSize는 한 번에 불러오는 줄 수입니다(서버가 정함). */
export type Page<T> = {
  items: T[];
  lastPosition: string | null;
  hasMore: boolean;
  pageSize: number;
};

/** 칩이 있는 목록 한 묶음입니다. counts는 위쪽 칩마다의 전체 수이고, 처리한 칩의 수는 찾는 글자에 맞는 수입니다. */
export type ListPage<T, S extends string = string> = Page<T> & { counts: Record<S, number> };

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

/** 칩 목록의 검색 조건입니다. 처리할 칩(openStatus)은 먼저 온 것부터 모두 보고, 찾기 글자(q)는 처리한 칩에서만 보냅니다. */
export function statusParams(status: string, openStatus: string, query: string): Record<string, string> {
  const text = query.trim();
  return status !== openStatus && text ? { status, q: text } : { status };
}

/**
 * 목록을 한 묶음씩 불러옵니다. load(null)은 처음부터 다시 읽고, load(위치)는 그 뒤 묶음을 지금 목록 아래에 붙입니다. 처리한 사람
 * 이름은 dagong-auth 계정 이름으로 바꿔 둡니다(adminIdOf). lastPage는 칸을 바꿔 page를 비운 동안에도 마지막으로 받은 묶음이라,
 * 위쪽 칩 수를 읽는 동안에도 보여 줄 때 씁니다(빈 칩이 깜빡이지 않게).
 */
export function usePagedList<T, P extends Page<T>>(
  api: string,
  params: Record<string, string>,
  adminIdOf: (row: T) => string | null,
) {
  const [page, setPage] = useState<P | null>(null);
  const [lastPage, setLastPage] = useState<P | null>(null);
  const [adminNames, setAdminNames] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const adminIdRef = useRef(adminIdOf);
  adminIdRef.current = adminIdOf;
  // 부를 때마다 새로 만든 params 객체가 와도 같은 조건이면 다시 읽지 않도록 글자로 바꿔 비교합니다.
  const search = new URLSearchParams(params).toString();

  useEffect(() => {
    if (page) setLastPage(page);
  }, [page]);

  const load = useCallback(
    async (cursor: string | null) => {
      setIsLoading(true);
      setError(null);
      try {
        const query = new URLSearchParams(search);
        if (cursor) query.set("cursor", cursor);
        const next = await apiRequest<P>(`${api}?${query}`, {}, "목록을 불러오지 못했어요.");
        setPage((previous) => (cursor && previous ? { ...next, items: [...previous.items, ...next.items] } : next));
        const names = await fetchAdminNames(next.items.flatMap((row) => adminIdRef.current(row) ?? []));
        setAdminNames((previous) => ({ ...previous, ...names }));
      } catch (failure) {
        setError(errorText(failure, "목록을 불러오지 못했어요."));
      } finally {
        setIsLoading(false);
      }
    },
    [api, search],
  );

  return { page, setPage, lastPage, adminNames, isLoading, error, load };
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

/**
 * 목록 아래 "더 보기"와 본 수입니다("12건 중 12건을 봤어요 · 20건씩 불러와요"). 모든 목록 메뉴가 이 줄 하나를 쓰고 단위만
 * 바꿉니다(신청·요청·처리 묶음 "건", 사진 "장", 맛객·사용자 "명", 가게 "곳"). 단위는 모두 받침이 있어 "을"을 붙입니다.
 */
export function MoreBar({
  page,
  unit,
  total,
  isLoading,
  onMore,
}: {
  page: Page<unknown>;
  unit: "건" | "장" | "명" | "곳";
  total: number;
  isLoading: boolean;
  onMore: () => void;
}) {
  const shown = page.items.length;
  if (shown === 0) return null;
  return (
    <div className="more">
      {page.hasMore && (
        <button className="btn" type="button" disabled={isLoading} onClick={onMore}>
          더 보기
        </button>
      )}
      <span>
        {NUMBER.format(total)}
        {unit} 중 {NUMBER.format(shown)}
        {unit}을 봤어요 · {NUMBER.format(page.pageSize)}
        {unit}씩 불러와요
      </span>
    </div>
  );
}

/** 서버(원격 DB)가 답하는 동안 목록·오른쪽 칸 자리에 보이는 안내입니다. */
export function Loading() {
  return <p className="a-empty">불러오는 중…</p>;
}
