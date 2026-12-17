import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "./api";
import { NUMBER, dayTimeLabel } from "./format";
import type { Summary } from "./menus";
import { useReportRules } from "./settings";
import { BlockSheet, REASONS, useOriginalImage, type Photo } from "./photoParts";
import {
  Avatar,
  Loading,
  MoreBar,
  ReportMemo,
  REASON_LABELS,
  SearchBox,
  errorText,
  reasonSummary,
  reporterCount,
  usePagedList,
  withoutRow,
  type ListStatus,
  type ReasonCount,
  type ReportItem,
} from "./reportParts";

/**
 * "맛객 신고" 메뉴입니다(관리자 시안 2026-12-16). 확인할 것은 신고가 관리자 확인 인원(운영 설정, 처음 3명) 이상 쌓이거나 불법·음란 사진 신고가 온 맛객을 먼저 오른
 * 순서로 보여 주고, 처리 끝은 처리한 신고 묶음을 최근 것부터 보여 줍니다. 처리는 두 가지입니다.
 * - 문제 없음: 확인 전 신고를 지웁니다. 남은 신고가 자동 가림 인원(운영 설정, 처음 5명) 아래면 앱의 가림이 저절로 풀립니다.
 * - 신고 맞음: 확인 전 신고를 남겨 계속 셉니다.
 */
type ReportedTaster = {
  accountId: string;
  nickname: string;
  avatarUrl: string | null;
  reporters: number;
  reasons: ReasonCount[];
  hidden: boolean;
  appealPending: boolean;
  requestedAt: string;
};

type Decision = "KEEP" | "CLEAR";

type DecisionRow = {
  accountId: string;
  nickname: string;
  avatarUrl: string | null;
  result: Decision;
  reporters: number;
  reasons: ReasonCount[];
  adminId: string;
  handledAt: string;
};

type TasterReport = {
  detail: {
    accountId: string;
    nickname: string;
    intro: string | null;
    avatarUrl: string | null;
    joinedAt: string;
    subscribers: number;
    reporters: number;
    hiddenAt: string | null;
    appealPending: boolean;
    reports: ReportItem[];
  };
  publicRecords: number;
  photos: Photo[];
};

const API = "/api/v1/matdagong/taster-reports";

export function TasterReportsView({ onCountsChanged }: { onCountsChanged: () => Promise<Summary | null> }) {
  const [status, setStatus] = useState<ListStatus>("OPEN");
  const [query, setQuery] = useState("");
  const list = usePagedList<ReportedTaster | DecisionRow, ListStatus>(API, status, "OPEN", query, (row) =>
    "adminId" in row ? row.adminId : null,
  );
  const { page, setPage, load } = list;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const { rules } = useReportRules();

  useEffect(() => {
    void load(null);
  }, [load]);

  const openRows = status === "OPEN" ? ((page?.items ?? []) as ReportedTaster[]) : [];
  const selected = openRows.find((row) => row.accountId === selectedId) ?? openRows[0] ?? null;

  /** 처리한 맛객을 확인할 것에서 빼고 칩 수와 왼쪽 메뉴 수를 맞춥니다. */
  const onDecided = (accountId: string) => {
    const index = openRows.findIndex((row) => row.accountId === accountId);
    setSelectedId(openRows[index + 1]?.accountId ?? openRows[index - 1]?.accountId ?? null);
    setPage((previous) => withoutRow(previous, (row) => row.accountId === accountId, "OPEN", "DONE"));
    void onCountsChanged();
  };

  const changeStatus = (next: ListStatus) => {
    if (next === status) return;
    setPage(null);
    setStatus(next);
  };

  return (
    <>
      <h1>맛객 신고</h1>
      <p className="sub">
        {status === "OPEN"
          ? rules
            ? `신고가 ${NUMBER.format(rules.review)}명 이상 쌓이거나 불법·음란 사진 신고가 오면 여기에 떠요. ${NUMBER.format(rules.hide)}명이 되면 앱에서 먼저 자동으로 가려요.`
            : "신고가 쌓이거나 불법·음란 사진 신고가 오면 여기에 떠요."
          : "처리한 신고는 여기로 옮겨져요. 최근에 처리한 것부터 보이고, 닉네임으로 찾을 수 있어요."}
      </p>
      <div className="bar">
        <button className={`chip${status === "OPEN" ? " on" : ""}`} type="button" onClick={() => changeStatus("OPEN")}>
          확인할 것 {list.counts ? NUMBER.format(list.counts.OPEN) : ""}
        </button>
        <button className={`chip${status === "DONE" ? " on" : ""}`} type="button" onClick={() => changeStatus("DONE")}>
          처리 끝 {list.counts ? NUMBER.format(list.counts.DONE) : ""}
        </button>
        <span className="sp"></span>
        {status === "OPEN" ? <span className="sort">먼저 온 신고부터 ↓</span> : <SearchBox onSearch={setQuery} />}
      </div>
      {list.error && <p className="a-error">{list.error}</p>}
      {!page && list.isLoading && <Loading />}
      {status === "OPEN" ? (
        page &&
        (openRows.length === 0 ? (
          <p className="a-empty">확인할 맛객 신고가 없어요.</p>
        ) : (
          <div className="split">
            <div className="list">
              {openRows.map((row) => (
                <button
                  key={row.accountId}
                  type="button"
                  className={`rcard${row.accountId === selected?.accountId ? " on" : ""}`}
                  onClick={() => setSelectedId(row.accountId)}
                >
                  <Avatar url={row.avatarUrl} />
                  <div className="rtext">
                    <div className="nm">{row.nickname}</div>
                    <div className="rs">
                      신고 {NUMBER.format(row.reporters)}명 · {reasonSummary(row.reasons)}
                    </div>
                  </div>
                  <span className={`st ${row.hidden ? "hid" : "req"}`}>{row.hidden ? "자동 가림" : "확인 요청"}</span>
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
            {selected && <ReportDetail key={selected.accountId} accountId={selected.accountId} onDecided={onDecided} />}
          </div>
        ))
      ) : (
        <DoneTable
          rows={(page?.items ?? []) as DecisionRow[]}
          adminNames={list.adminNames}
          isLoaded={page !== null}
          query={query}
        />
      )}
      {status === "DONE" && page && (
        <MoreBar
          page={page}
          shown={page.items.length}
          total={page.counts.DONE}
          isLoading={list.isLoading}
          onMore={() => void load(page.lastPosition)}
        />
      )}
    </>
  );
}

function ReportDetail({ accountId, onDecided }: { accountId: string; onDecided: (accountId: string) => void }) {
  const [report, setReport] = useState<TasterReport | null>(null);
  const [blocking, setBlocking] = useState<Photo | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { rules, error: rulesError } = useReportRules();

  const load = useCallback(async () => {
    try {
      setReport(await apiRequest<TasterReport>(`${API}/${accountId}`, {}, "맛객 정보를 불러오지 못했어요."));
    } catch (failure) {
      setError(errorText(failure, "맛객 정보를 불러오지 못했어요."));
    }
  }, [accountId]);

  useEffect(() => {
    void load();
  }, [load]);

  const decide = async (decision: Decision) => {
    setIsSaving(true);
    setError(null);
    try {
      await apiRequest(
        `${API}/${accountId}/decision`,
        { method: "POST", body: JSON.stringify({ decision }) },
        "처리하지 못했어요.",
      );
      onDecided(accountId);
    } catch (failure) {
      setError(errorText(failure, "처리하지 못했어요."));
      setIsSaving(false);
    }
  };

  const shownError = error ?? rulesError;
  if (!report || !rules) {
    return <div className="detail">{shownError ? <p className="a-error">{shownError}</p> : <Loading />}</div>;
  }
  const { detail } = report;
  const isHidden = detail.hiddenAt !== null;
  const pending = detail.reports.filter((item) => item.status === "PENDING");
  // 문제 없음은 확인 전 신고만 지웁니다. 전에 "신고 맞음"으로 남긴 신고만으로도 자동 가림 인원이면 계속 가려집니다.
  const keptReporters = reporterCount(detail.reports.filter((item) => item.status === "ACTIONED"));
  const clearLabel = !isHidden
    ? "문제 없음 · 신고 지우기"
    : keptReporters < rules.hide
      ? "문제 없음 · 가림 풀기"
      : "문제 없음 · 새 신고 지우기";
  return (
    <div className="detail">
      <div className="dhead">
        <Avatar url={detail.avatarUrl} />
        <div className="rtext">
          <div className="nm">{detail.nickname}</div>
          <div className="in">
            {detail.intro?.trim() || "소개 없음"} · {joinedLabel(detail.joinedAt)}
          </div>
        </div>
        <div className="num">
          <div>
            <b>{NUMBER.format(report.publicRecords)}곳</b>공개 기록
          </div>
          <div>
            <b>{NUMBER.format(detail.subscribers)}명</b>구독자
          </div>
          <div>
            <b>{NUMBER.format(detail.reporters)}명</b>신고
          </div>
        </div>
      </div>
      <div className="dbody">
        <div className="notice">
          {noticeText(detail.reporters, isHidden, pending, rules.hide)}
          {detail.appealPending && " 이 맛객이 보낸 이의 신청도 있어요."}
        </div>
        <div className="sec">받은 신고</div>
        {detail.reports.map((item) => (
          <div className="rep" key={item.reportId}>
            <span className={`why${item.status === "ACTIONED" ? " gray2" : ""}`}>{REASON_LABELS[item.reason]}</span>
            <ReportMemo report={item} note={item.status === "ACTIONED" ? "전에 신고 맞음으로 처리" : undefined} />
          </div>
        ))}
        <div className="sec">이 맛객의 사진</div>
        {report.photos.length === 0 ? (
          <p className="gray">다른 사람에게 보이는 사진이 없어요.</p>
        ) : (
          <div className="strip">
            {report.photos.map((photo) =>
              photo.block ? (
                <BlockedTile key={`${photo.kind}-${photo.id}`} photo={photo} />
              ) : (
                <button
                  key={`${photo.kind}-${photo.id}`}
                  className="ph"
                  type="button"
                  title="이 사진 가리기"
                  onClick={() => setBlocking(photo)}
                >
                  <img src={photo.url} alt="" loading="lazy" />
                  <span>가리기</span>
                </button>
              ),
            )}
          </div>
        )}
      </div>
      {error && <p className="a-error">{error}</p>}
      <div className="acts">
        <button className="btn" type="button" disabled={isSaving} onClick={() => void decide("CLEAR")}>
          {clearLabel}
        </button>
        <button className="btn pri" type="button" disabled={isSaving} onClick={() => void decide("KEEP")}>
          {isHidden ? "신고 맞음 · 계속 가리기" : "신고 맞음 · 신고 남기기"}
        </button>
      </div>
      {blocking && (
        <BlockSheet
          photo={blocking}
          onClose={() => setBlocking(null)}
          onBlocked={() => {
            setBlocking(null);
            void load();
          }}
        />
      )}
    </div>
  );
}

/** 가린 사진 칸입니다. 원본을 흐리게 보여 주고, 가린 이유는 마우스를 올리면 보입니다. */
function BlockedTile({ photo }: { photo: Photo }) {
  const imageUrl = useOriginalImage(photo);
  const reason = REASONS.find((item) => item.value === photo.block?.reason)?.short;
  return (
    <div className="ph off" title={reason ? `${reason} 이유로 가린 사진` : undefined}>
      {imageUrl ? <img src={imageUrl} alt="" /> : <div className="ph-empty" />}
      <span>가린 사진</span>
    </div>
  );
}

function DoneTable({
  rows,
  adminNames,
  isLoaded,
  query,
}: {
  rows: DecisionRow[];
  adminNames: Record<string, string>;
  isLoaded: boolean;
  query: string;
}) {
  if (!isLoaded) return null;
  if (rows.length === 0) {
    return <p className="a-empty">{query.trim() ? "찾는 닉네임이 없어요." : "처리한 신고가 없어요."}</p>;
  }
  return (
    <div className="tbl">
      <div className="tr th">
        <span className="c-av"></span>
        <span className="c-nm">맛객</span>
        <span className="c-rs">받은 신고</span>
        <span className="c-res">처리 결과</span>
        <span className="c-by">처리한 사람 · 때</span>
      </div>
      {rows.map((row) => (
        <div className="tr" key={`${row.accountId}-${row.handledAt}`}>
          <Avatar url={row.avatarUrl} />
          <span className="c-nm">{row.nickname}</span>
          <span className="c-rs">
            신고 {NUMBER.format(row.reporters)}명 · {reasonSummary(row.reasons)}
          </span>
          <span className="c-res">
            {/* 처리할 때 가려져 있었는지는 남기지 않아, 시안의 "계속 가림·가림 풀기" 대신 처리한 내용을 씁니다. */}
            <span className={`res ${row.result === "KEEP" ? "keep" : "free"}`}>
              {row.result === "KEEP" ? "신고 맞음" : "문제 없음"}
            </span>
          </span>
          <span className="c-by">
            {adminNames[row.adminId] ?? "관리자"} · {dayTimeLabel(row.handledAt)}
          </span>
        </div>
      ))}
    </div>
  );
}

/** 오른쪽 칸 위 안내입니다. 왜 확인 목록에 올랐는지 알려 줍니다. */
function noticeText(reporters: number, isHidden: boolean, pending: ReportItem[], hideAt: number): string {
  if (isHidden)
    return `신고 ${NUMBER.format(reporters)}명이 쌓여 앱에서 자동으로 가려진 상태예요. 확인하고 처리해 주세요.`;
  if (pending.some((item) => item.reason === "ILLEGAL_PHOTO")) {
    return "불법·음란 사진 신고가 와서 올라왔어요. 아래 사진을 보고 처리해 주세요.";
  }
  return `신고 ${NUMBER.format(reporters)}명이 쌓여 올라왔어요. ${NUMBER.format(hideAt)}명이 되면 앱에서 자동으로 가려져요.`;
}

/** "가입 12일"입니다. 가입한 날은 "오늘 가입"입니다. */
function joinedLabel(joinedAt: string): string {
  const days = Math.floor((Date.now() - Date.parse(joinedAt)) / 86_400_000);
  return days < 1 ? "오늘 가입" : `가입 ${NUMBER.format(days)}일`;
}
