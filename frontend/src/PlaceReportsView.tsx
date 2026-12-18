import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "./api";
import { NUMBER, dayTimeLabel, daysAgo, timeAgo } from "./format";
import type { Summary } from "./menus";
import { Loading, MoreBar, SearchBox, errorText, usePagedList, withoutRow } from "./reportParts";

/**
 * "가게 제보" 메뉴입니다(관리자 시안 2026-12-16). 맛집 상세 "정보 제보"로 들어온 수정 요청을 가게마다 한 줄로 묶고, 오른쪽에서
 * 가게 정보를 바로 고쳐 반영합니다. 주소를 고치면 그 주소로 위치도 옮기고, 지도 핀 옮기기는 "준비 중"입니다(2026-12-17 사용자
 * 결정). 폐업으로 표시하면 앱 발견 지도·검색에서 빠지고 상세·내 기록에 폐업 표시가 붙습니다. 처리하면 제보한 사람에게 앱 알림이
 * 갑니다.
 */
type Status = "RECEIVED" | "APPLIED" | "REJECTED";

/**
 * 이 목록에 오는 제보 이유입니다. 맛다공 PlaceReportModels.PlaceReportReason과 같은 값이고, 이름은 앱 제보 화면 이름에 "틀림"을
 * 붙였습니다. 메뉴·가격 제보(MENU_CHANGED·WRONG_PRICE)는 관리자를 거치지 않고 그 맛객에게 바로 알리므로 여기 오지 않습니다(2026-12-18).
 * 이전(MOVED)은 "고친 내용 반영"에서 새 주소를 넣으면 위치도 다시 찾습니다.
 */
type PlaceReportReason =
  | "CLOSED"
  | "MOVED"
  | "WRONG_NAME"
  | "WRONG_ADDRESS"
  | "WRONG_PHONE"
  | "WRONG_LOCATION"
  | "OTHER";

const REASON_LABELS: Record<PlaceReportReason, string> = {
  CLOSED: "폐업",
  MOVED: "이전",
  WRONG_NAME: "이름 틀림",
  WRONG_ADDRESS: "주소 틀림",
  WRONG_PHONE: "전화번호 틀림",
  WRONG_LOCATION: "위치 틀림",
  OTHER: "기타",
};

type ReasonCount = { reason: PlaceReportReason; count: number };

type ReportedPlace = {
  placeId: string;
  name: string;
  category: string;
  address: string;
  photoUrl: string | null;
  closed: boolean;
  reporters: number;
  reasons: ReasonCount[];
  requestedAt: string;
  result: "APPLIED" | "REJECTED" | null;
  handledBy: string | null;
  handledAt: string | null;
};

type PlaceReportDetail = {
  placeId: string;
  name: string;
  category: string;
  address: string;
  roadAddress: string | null;
  lotAddress: string | null;
  phone: string | null;
  kakaoUrl: string | null;
  closedAt: string | null;
  photoUrl: string | null;
  publicRecords: number;
  reports: {
    reportId: string;
    reporterName: string | null;
    reason: PlaceReportReason;
    memo: string | null;
    reportedAt: string;
  }[];
};

const API = "/api/v1/matdagong/place-reports";

const CHIPS: readonly { value: Status; label: string }[] = [
  { value: "RECEIVED", label: "접수" },
  { value: "APPLIED", label: "반영" },
  { value: "REJECTED", label: "반영 안 함" },
];

export function PlaceReportsView({ onCountsChanged }: { onCountsChanged: () => Promise<Summary | null> }) {
  const [status, setStatus] = useState<Status>("RECEIVED");
  const [query, setQuery] = useState("");
  const list = usePagedList<ReportedPlace, Status>(API, status, "RECEIVED", query, (row) => row.handledBy);
  const { page, setPage, load } = list;
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    void load(null);
  }, [load]);

  const openRows = status === "RECEIVED" ? (page?.items ?? []) : [];
  const selected = openRows.find((row) => row.placeId === selectedId) ?? openRows[0] ?? null;

  const onDecided = (placeId: string, result: "APPLIED" | "REJECTED") => {
    const index = openRows.findIndex((row) => row.placeId === placeId);
    setSelectedId(openRows[index + 1]?.placeId ?? openRows[index - 1]?.placeId ?? null);
    setPage((previous) => withoutRow(previous, (row) => row.placeId === placeId, "RECEIVED", result));
    void onCountsChanged();
  };

  const changeStatus = (next: Status) => {
    if (next === status) return;
    setPage(null);
    setStatus(next);
  };

  return (
    <>
      <h1>가게 제보</h1>
      <p className="sub">
        {status === "RECEIVED"
          ? '맛집 상세의 "정보 제보"로 들어온 수정 요청이에요. 같은 가게 제보는 한 줄로 묶고, 고칠 칸을 바로 고쳐 반영해요.'
          : "처리한 제보는 여기로 옮겨져요. 최근에 처리한 것부터 보이고, 가게 이름으로 찾을 수 있어요."}
      </p>
      <div className="bar">
        {CHIPS.map((chip) => (
          <button
            key={chip.value}
            className={`chip${status === chip.value ? " on" : ""}`}
            type="button"
            onClick={() => changeStatus(chip.value)}
          >
            {chip.label} {list.counts ? NUMBER.format(list.counts[chip.value]) : ""}
          </button>
        ))}
        <span className="sp"></span>
        {status === "RECEIVED" ? (
          <span className="sort">먼저 온 제보부터 ↓</span>
        ) : (
          <SearchBox onSearch={setQuery} placeholder="가게 이름으로 찾기" />
        )}
      </div>
      {list.error && <p className="a-error">{list.error}</p>}
      {!page && list.isLoading && <Loading />}
      {status === "RECEIVED"
        ? page &&
          (openRows.length === 0 ? (
            <p className="a-empty">확인할 가게 제보가 없어요.</p>
          ) : (
            <div className="split">
              <div className="list">
                {openRows.map((row) => (
                  <button
                    key={row.placeId}
                    type="button"
                    className={`rcard${row.placeId === selected?.placeId ? " on" : ""}`}
                    onClick={() => setSelectedId(row.placeId)}
                  >
                    <PlacePhoto url={row.photoUrl} />
                    <div className="rtext">
                      <div className="nm">{row.name}</div>
                      <div className="rs">
                        제보 {NUMBER.format(row.reporters)}명 · {reasonSummary(row.reasons)}
                      </div>
                    </div>
                    <span className="st req">{daysAgo(row.requestedAt)}</span>
                  </button>
                ))}
                {page.hasMore && (
                  <button
                    className="btn"
                    type="button"
                    disabled={list.isLoading}
                    onClick={() => void load(page.lastPosition)}
                  >
                    더 보기
                  </button>
                )}
              </div>
              {selected && <PlaceDetail key={selected.placeId} placeId={selected.placeId} onDecided={onDecided} />}
            </div>
          ))
        : page &&
          (page.items.length === 0 ? (
            <p className="a-empty">{query.trim() ? "찾는 가게가 없어요." : "처리한 제보가 없어요."}</p>
          ) : (
            <HandledTable
              rows={page.items}
              adminNames={list.adminNames}
              onReopened={(placeId) =>
                setPage(
                  (previous) =>
                    previous && {
                      ...previous,
                      items: previous.items.map((row) => (row.placeId === placeId ? { ...row, closed: false } : row)),
                    },
                )
              }
            />
          ))}
      {status !== "RECEIVED" && page && (
        <MoreBar
          page={page}
          shown={page.items.length}
          total={page.counts[status]}
          isLoading={list.isLoading}
          onMore={() => void load(page.lastPosition)}
        />
      )}
    </>
  );
}

function PlaceDetail({
  placeId,
  onDecided,
}: {
  placeId: string;
  onDecided: (placeId: string, result: "APPLIED" | "REJECTED") => void;
}) {
  const [detail, setDetail] = useState<PlaceReportDetail | null>(null);
  const [form, setForm] = useState({ name: "", address: "", phone: "" });
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const next = await apiRequest<PlaceReportDetail>(`${API}/${placeId}`, {}, "가게 정보를 불러오지 못했어요.");
      setDetail(next);
      setForm({ name: next.name, address: next.address, phone: next.phone ?? "" });
    } catch (failure) {
      setError(errorText(failure, "가게 정보를 불러오지 못했어요."));
    }
  }, [placeId]);

  useEffect(() => {
    void load();
  }, [load]);

  const decide = async (action: "APPLY" | "CLOSE" | "REJECT") => {
    setIsSaving(true);
    setError(null);
    try {
      await apiRequest(
        `${API}/${placeId}/decision`,
        { method: "POST", body: JSON.stringify(action === "APPLY" ? { action, ...form } : { action }) },
        "처리하지 못했어요.",
      );
      onDecided(placeId, action === "REJECT" ? "REJECTED" : "APPLIED");
    } catch (failure) {
      setError(errorText(failure, "처리하지 못했어요."));
      setIsSaving(false);
    }
  };

  if (!detail) return <div className="detail">{error ? <p className="a-error">{error}</p> : <Loading />}</div>;
  const changed = {
    name: form.name.trim() !== detail.name,
    address: form.address.trim() !== detail.address,
    phone: form.phone.trim() !== (detail.phone ?? ""),
  };
  const hasChange = changed.name || changed.address || changed.phone;
  return (
    <div className="detail">
      <div className="dhead">
        <PlacePhoto url={detail.photoUrl} isBig />
        <div className="rtext">
          <div className="nm">{detail.name}</div>
          <div className="in">
            {shortCategory(detail.category)} · {shortArea(detail.lotAddress ?? detail.address)} · 맛객 기록{" "}
            {NUMBER.format(detail.publicRecords)}개
          </div>
        </div>
        <div className="num">
          {detail.kakaoUrl && (
            <a className="btn" href={detail.kakaoUrl} target="_blank" rel="noreferrer">
              카카오맵에서 확인 ↗
            </a>
          )}
        </div>
      </div>
      <div className="dbody">
        {detail.closedAt && <div className="notice">이미 폐업으로 표시한 가게예요.</div>}
        <div className="sec">받은 제보</div>
        {detail.reports.map((report) => (
          <div className="rep" key={report.reportId}>
            <span className="why">{REASON_LABELS[report.reason]}</span>
            <div className="memo">
              {report.memo?.trim() || "설명 없음"}
              <small>
                {report.reporterName ?? "알 수 없는 사용자"} · {timeAgo(report.reportedAt)}
              </small>
            </div>
          </div>
        ))}
        <div className="sec">가게 정보 고치기</div>
        <div className="fields">
          <FieldInput
            label="가게 이름"
            value={form.name}
            current={changed.name ? detail.name : null}
            onChange={(name) => setForm((previous) => ({ ...previous, name }))}
          />
          <FieldInput
            label="주소"
            value={form.address}
            current={changed.address ? detail.address : null}
            hint="주소를 고치면 그 주소로 위치도 옮겨요"
            onChange={(address) => setForm((previous) => ({ ...previous, address }))}
          />
          <FieldInput
            label="전화번호"
            value={form.phone}
            current={changed.phone ? detail.phone || "없음" : null}
            onChange={(phone) => setForm((previous) => ({ ...previous, phone }))}
          />
          {/* 지도 핀 옮기기는 관리자 화면에 카카오 지도를 붙일 때 만듭니다(그때까지 주소로 위치를 옮김). */}
          <label className="soon">
            위치<span className="in2">지도에서 핀 옮기기 · 준비 중</span>
          </label>
        </div>
      </div>
      {error && <p className="a-error">{error}</p>}
      <div className="acts">
        <button
          className="btn"
          type="button"
          disabled={isSaving || detail.closedAt !== null}
          onClick={() => void decide("CLOSE")}
        >
          폐업으로 표시
        </button>
        <span style={{ flex: 1 }} />
        <button className="btn" type="button" disabled={isSaving} onClick={() => void decide("REJECT")}>
          반영 안 함
        </button>
        <button
          className="btn pri"
          type="button"
          disabled={isSaving || !hasChange || !form.name.trim()}
          onClick={() => void decide("APPLY")}
        >
          고친 내용 반영
        </button>
      </div>
    </div>
  );
}

/** 가게 정보 칸 하나입니다. 고친 칸은 코랄색으로 바뀌고 "지금: 원래 값"이 보입니다(시안). */
function FieldInput({
  label,
  value,
  current,
  hint,
  onChange,
}: {
  label: string;
  value: string;
  current: string | null;
  hint?: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className={current !== null ? "chg" : undefined}>
      {label}
      <input className="in2" value={value} onChange={(event) => onChange(event.target.value)} />
      {current !== null && (
        <small>
          지금: {current}
          {hint && ` · ${hint}`}
        </small>
      )}
    </label>
  );
}

function HandledTable({
  rows,
  adminNames,
  onReopened,
}: {
  rows: ReportedPlace[];
  adminNames: Record<string, string>;
  onReopened: (placeId: string) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const reopen = async (placeId: string) => {
    setError(null);
    try {
      await apiRequest(`${API}/${placeId}/reopen`, { method: "POST" }, "되돌리지 못했어요.");
      onReopened(placeId);
    } catch (failure) {
      setError(errorText(failure, "되돌리지 못했어요."));
    }
  };
  return (
    <>
      {error && <p className="a-error">{error}</p>}
      <div className="tbl">
        <div className="tr th">
          <span className="c-av"></span>
          <span className="c-nm">가게</span>
          <span className="c-rs">받은 제보</span>
          <span className="c-res">지금</span>
          <span className="c-by">처리한 사람 · 때</span>
        </div>
        {rows.map((row) => (
          <div className="tr" key={`${row.placeId}-${row.handledAt}`}>
            <PlacePhoto url={row.photoUrl} isSmall />
            <span className="c-nm" title={row.name}>
              {row.name}
            </span>
            <span className="c-rs">
              제보 {NUMBER.format(row.reporters)}명 · {reasonSummary(row.reasons)}
            </span>
            <span className="c-res">
              {row.closed ? (
                <>
                  <span className="res keep">폐업</span>
                  <button className="lnk" type="button" onClick={() => void reopen(row.placeId)}>
                    되돌리기
                  </button>
                </>
              ) : (
                <span className="res free">영업 중</span>
              )}
            </span>
            <span className="c-by">
              {(row.handledBy && adminNames[row.handledBy]) ?? "관리자"} ·{" "}
              {row.handledAt ? dayTimeLabel(row.handledAt) : ""}
            </span>
          </div>
        ))}
      </div>
    </>
  );
}

/** 가게 사진입니다. 공개 기록 사진이 없으면 다공 심벌을 보여 줍니다. */
function PlacePhoto({
  url,
  isBig = false,
  isSmall = false,
}: {
  url: string | null;
  isBig?: boolean;
  isSmall?: boolean;
}) {
  return (
    <div
      className={`pic${isBig ? " big" : ""}${isSmall ? " small" : ""}${url ? "" : " none"}`}
      style={{ backgroundImage: `url(${url ?? "/assets/brand/brand-symbol.png"})` }}
    />
  );
}

/** "전화번호 틀림 2, 기타 1"입니다. 한 건뿐인 이유는 수를 빼고 이름만 씁니다(시안 "폐업"). */
function reasonSummary(reasons: ReasonCount[]): string {
  return reasons
    .map((item) =>
      item.count > 1 ? `${REASON_LABELS[item.reason]} ${NUMBER.format(item.count)}` : REASON_LABELS[item.reason],
    )
    .join(", ");
}

/** 카카오 분류 "음식점 > 일식 > 라멘"의 마지막 칸입니다(앱 utils/format.ts shortCategory와 같은 생각). */
function shortCategory(category: string): string {
  const parts = category.split(">").map((part) => part.trim());
  return parts[parts.length - 1] || category;
}

/** "서울 마포구 서교동 123-4"에서 "마포구 서교동"입니다. */
function shortArea(address: string): string {
  const parts = address.split(/\s+/);
  return parts.length >= 3 ? `${parts[1]} ${parts[2]}` : address;
}
