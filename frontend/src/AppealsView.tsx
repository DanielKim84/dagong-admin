import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "./api";
import { NUMBER, dayLabel, dayTimeLabel, subjectParticle } from "./format";
import type { Summary } from "./menus";
import { useReportRules, type ReportRules } from "./settings";
import {
  Avatar,
  Loading,
  MoreBar,
  ReportMemo,
  REASON_LABELS,
  SearchBox,
  errorText,
  reporterCount,
  usePagedList,
  withoutRow,
  type ListStatus,
  type ReportItem,
} from "./reportParts";

/**
 * "이의 신청" 메뉴입니다(관리자 시안 2026-12-16). 신고로 가려진 맛객이 보낸 신청을 먼저 온 것부터 봅니다. 해명된 신고만 골라
 * 지우면 남은 신고로 다시 세어 자동 가림 인원 아래면 가림이 저절로 풀리고, 받아들이지 않으면 신고를 그대로 둡니다(맛객은 다시 신청할 수
 * 있는 날 수가 지나야 다시 신청). 두 숫자는 "운영 설정"의 신고 기준입니다(useReportRules).
 * 어느 쪽이든 답변을 써야 처리되고, 답변은 앱 알림과 나 탭 안내로 갑니다. 서버는 맛다공 AdminTasterReportController입니다.
 */
type AppealStatus = "PENDING" | "REJECTED" | "ACCEPTED";

type AppealRow = {
  appealId: string;
  accountId: string;
  nickname: string;
  avatarUrl: string | null;
  hidden: boolean;
  afterKeep: boolean;
  reporters: number;
  requestedAt: string;
  status: AppealStatus;
  removedReports: number | null;
  adminId: string | null;
  handledAt: string | null;
};

type AppealDetail = {
  appealId: string;
  accountId: string;
  nickname: string;
  avatarUrl: string | null;
  message: string;
  requestedAt: string;
  status: AppealStatus;
  ordinal: number;
  hiddenAt: string | null;
  lastDecision: { result: "KEEP" | "CLEAR"; adminId: string; handledAt: string } | null;
  reports: ReportItem[];
};

const API = "/api/v1/matdagong/appeals";
/** 답변 최대 글자 수입니다. 맛다공 AppealDecisionRequest, DB taster_appeals.reply(VARCHAR(500))와 같습니다. */
const REPLY_MAX = 500;

export function AppealsView({ onCountsChanged }: { onCountsChanged: () => Promise<Summary | null> }) {
  const [status, setStatus] = useState<ListStatus>("OPEN");
  const [query, setQuery] = useState("");
  const list = usePagedList<AppealRow, ListStatus>(API, status, "OPEN", query, (row) => row.adminId);
  const { page, setPage, load } = list;
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    void load(null);
  }, [load]);

  const rows = page?.items ?? [];
  const selected = status === "OPEN" ? (rows.find((row) => row.appealId === selectedId) ?? rows[0] ?? null) : null;

  const onDecided = (appealId: string) => {
    const index = rows.findIndex((row) => row.appealId === appealId);
    setSelectedId(rows[index + 1]?.appealId ?? rows[index - 1]?.appealId ?? null);
    setPage((previous) => withoutRow(previous, (row) => row.appealId === appealId, "OPEN", "DONE"));
    void onCountsChanged();
  };

  const changeStatus = (next: ListStatus) => {
    if (next === status) return;
    setPage(null);
    setStatus(next);
  };

  return (
    <>
      <h1>이의 신청</h1>
      <p className="sub">
        신고로 가려진 맛객이 억울하다고 보낸 신청이에요. 해명된 신고만 골라 지우면 남은 신고로 다시 세어, 5건 아래면
        가림이 저절로 풀려요. 처리할 때 쓴 답변은 알림으로 가요.
      </p>
      <div className="bar">
        <button className={`chip${status === "OPEN" ? " on" : ""}`} type="button" onClick={() => changeStatus("OPEN")}>
          확인할 것 {list.counts ? NUMBER.format(list.counts.OPEN) : ""}
        </button>
        <button className={`chip${status === "DONE" ? " on" : ""}`} type="button" onClick={() => changeStatus("DONE")}>
          처리 끝 {list.counts ? NUMBER.format(list.counts.DONE) : ""}
        </button>
        <span className="sp"></span>
        {status === "OPEN" ? <span className="sort">먼저 온 신청부터 ↓</span> : <SearchBox onSearch={setQuery} />}
      </div>
      {list.error && <p className="a-error">{list.error}</p>}
      {!page && list.isLoading && <Loading />}
      {status === "OPEN" ? (
        page &&
        (rows.length === 0 ? (
          <p className="a-empty">확인할 이의 신청이 없어요.</p>
        ) : (
          <div className="split">
            <div className="list">
              {rows.map((row) => (
                <button
                  key={row.appealId}
                  type="button"
                  className={`rcard${row.appealId === selected?.appealId ? " on" : ""}`}
                  onClick={() => setSelectedId(row.appealId)}
                >
                  <Avatar url={row.avatarUrl} />
                  <div className="rtext">
                    <div className="nm">{row.nickname}</div>
                    <div className="rs">
                      {row.hidden ? "가려짐" : "가림 풀림"} · 신고 {NUMBER.format(row.reporters)}건 ·{" "}
                      {dayLabel(row.requestedAt)} 신청
                    </div>
                  </div>
                  <AppealBadge row={row} />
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
            {selected && (
              <AppealDetailPane key={selected.appealId} appealId={selected.appealId} onDecided={onDecided} />
            )}
          </div>
        ))
      ) : (
        <HandledTable rows={rows} adminNames={list.adminNames} isLoaded={page !== null} query={query} />
      )}
      {status === "DONE" && page && (
        <MoreBar
          page={page}
          shown={rows.length}
          total={page.counts.DONE}
          isLoading={list.isLoading}
          onMore={() => void load(page.lastPosition)}
        />
      )}
    </>
  );
}

/** 목록 오른쪽 표시입니다. 관리자가 "신고 맞음"으로 둔 뒤 낸 신청인지, 자동으로 가려진 뒤 바로 낸 신청인지 구분합니다. */
function AppealBadge({ row }: { row: AppealRow }) {
  if (!row.hidden) return <span className="st done">가림 풀림</span>;
  return row.afterKeep ? <span className="st hid">계속 가림 뒤</span> : <span className="st req">자동 가림</span>;
}

function AppealDetailPane({ appealId, onDecided }: { appealId: string; onDecided: (appealId: string) => void }) {
  const [appeal, setAppeal] = useState<AppealDetail | null>(null);
  const [adminName, setAdminName] = useState<string | null>(null);
  const [removing, setRemoving] = useState<Set<string>>(new Set());
  const [replying, setReplying] = useState<"ACCEPT" | "REJECT" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { rules, error: rulesError } = useReportRules();

  const load = useCallback(async () => {
    try {
      const next = await apiRequest<AppealDetail>(`${API}/${appealId}`, {}, "이의 신청을 불러오지 못했어요.");
      setAppeal(next);
      if (next.lastDecision) {
        const names = await apiRequest<Record<string, string>>(
          `/api/v1/accounts/names?ids=${next.lastDecision.adminId}`,
        );
        setAdminName(names[next.lastDecision.adminId] ?? null);
      }
    } catch (failure) {
      setError(errorText(failure, "이의 신청을 불러오지 못했어요."));
    }
  }, [appealId]);

  useEffect(() => {
    void load();
  }, [load]);

  const shownError = error ?? rulesError;
  if (!appeal || !rules) {
    return <div className="detail">{shownError ? <p className="a-error">{shownError}</p> : <Loading />}</div>;
  }
  const isHidden = appeal.hiddenAt !== null;
  const remaining = reporterCount(appeal.reports.filter((item) => !removing.has(item.reportId)));
  const outcome = { removed: removing.size, remaining, willLift: isHidden && remaining < rules.hide };
  const toggle = (reportId: string) =>
    setRemoving((previous) => {
      const next = new Set(previous);
      if (!next.delete(reportId)) next.add(reportId);
      return next;
    });

  return (
    <div className="detail">
      <div className="dhead">
        <Avatar url={appeal.avatarUrl} />
        <div className="rtext">
          <div className="nm">{appeal.nickname}</div>
          <div className="in">
            {historyLine(appeal, adminName)} · 이의 신청 {ordinalLabel(appeal.ordinal)}
          </div>
        </div>
      </div>
      <div className="dbody">
        <div className="ask">
          <b>맛객이 보낸 이의 신청</b>
          {appeal.message}
          <small>{dayTimeLabel(appeal.requestedAt)}</small>
        </div>
        <div className="sec">받은 신고 · 지울 신고를 고르세요</div>
        {appeal.reports.map((item) => (
          <button className="rep pick" type="button" key={item.reportId} onClick={() => toggle(item.reportId)}>
            <span className={`ck${removing.has(item.reportId) ? " on" : ""}`}></span>
            <span className="why">{REASON_LABELS[item.reason]}</span>
            <ReportMemo report={item} />
          </button>
        ))}
      </div>
      {error && <p className="a-error">{error}</p>}
      <div className="acts">
        <span className="gray guide">{outcomeText(outcome, isHidden, rules.hide)}</span>
        <button className="btn" type="button" onClick={() => setReplying("REJECT")}>
          받아들이지 않음
        </button>
        <button className="btn pri" type="button" disabled={removing.size === 0} onClick={() => setReplying("ACCEPT")}>
          고른 신고 {NUMBER.format(removing.size)}건 지우기
        </button>
      </div>
      {replying && (
        <ReplySheet
          appeal={appeal}
          removeReportIds={replying === "ACCEPT" ? [...removing] : []}
          remaining={replying === "ACCEPT" ? remaining : reporterCount(appeal.reports)}
          isHidden={isHidden}
          rules={rules}
          onClose={() => setReplying(null)}
          onDone={() => onDecided(appeal.appealId)}
        />
      )}
    </div>
  );
}

/** "답변 보내기" 창입니다. 답변은 꼭 써야 처리됩니다(서버도 같은 규칙). */
function ReplySheet({
  appeal,
  removeReportIds,
  remaining,
  isHidden,
  rules,
  onClose,
  onDone,
}: {
  appeal: AppealDetail;
  removeReportIds: string[];
  remaining: number;
  isHidden: boolean;
  rules: ReportRules;
  onClose: () => void;
  onDone: () => void;
}) {
  const [reply, setReply] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isAccept = removeReportIds.length > 0;
  const stays = isHidden && remaining >= rules.hide;

  const submit = async () => {
    if (!reply.trim()) return;
    setIsSaving(true);
    setError(null);
    try {
      await apiRequest(
        `${API}/${appeal.appealId}/decision`,
        { method: "POST", body: JSON.stringify({ removeReportIds, reply: reply.trim() }) },
        "처리하지 못했어요.",
      );
      onDone();
    } catch (failure) {
      setError(errorText(failure, "처리하지 못했어요."));
      setIsSaving(false);
    }
  };

  return (
    <div className="sheet">
      <div className="dim" onClick={onClose} />
      <div className="modal reply">
        <div className="body">
          <h2>{appeal.nickname}님에게 답변 보내기</h2>
          <div className="sum">
            <b>
              {isAccept ? `신고 ${NUMBER.format(removeReportIds.length)}건을 지워요` : "이의 신청을 받아들이지 않아요"}
            </b>
            {isAccept ? `남은 신고 ${NUMBER.format(remaining)}건` : `신고 ${NUMBER.format(remaining)}건 그대로`}
            {isHidden && (stays ? " · 계속 가려져요" : " · 가림이 풀려요")}
            {!isAccept && ` · ${NUMBER.format(rules.retryDays)}일 뒤 다시 신청할 수 있어요`}
          </div>
          <textarea
            value={reply}
            maxLength={REPLY_MAX}
            placeholder={
              isAccept ? "어떤 신고를 왜 지웠는지 알려 주세요" : "왜 받아들이지 않는지 맛객이 알 수 있게 적어 주세요"
            }
            onChange={(event) => setReply(event.target.value)}
          />
          <p className="gray">답변은 앱 알림으로 가고, 나 탭의 안내에도 보여요.</p>
          {error && <p className="a-error">{error}</p>}
          <div className="acts">
            <button className="btn" type="button" onClick={onClose}>
              취소
            </button>
            <button
              className="btn pri"
              type="button"
              disabled={!reply.trim() || isSaving}
              onClick={() => void submit()}
            >
              답변 보내고 처리하기
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function HandledTable({
  rows,
  adminNames,
  isLoaded,
  query,
}: {
  rows: AppealRow[];
  adminNames: Record<string, string>;
  isLoaded: boolean;
  query: string;
}) {
  if (!isLoaded) return null;
  if (rows.length === 0) {
    return <p className="a-empty">{query.trim() ? "찾는 닉네임이 없어요." : "처리한 이의 신청이 없어요."}</p>;
  }
  return (
    <div className="tbl">
      <div className="tr th">
        <span className="c-av"></span>
        <span className="c-nm">맛객</span>
        <span className="c-rs">남은 신고</span>
        <span className="c-res">처리 결과</span>
        <span className="c-by">처리한 사람 · 때</span>
      </div>
      {rows.map((row) => (
        <div className="tr" key={row.appealId}>
          <Avatar url={row.avatarUrl} />
          <span className="c-nm">{row.nickname}</span>
          <span className="c-rs">
            신고 {NUMBER.format(row.reporters)}건 · {row.hidden ? "가려짐" : "보임"} · {dayLabel(row.requestedAt)} 신청
          </span>
          <span className="c-res">
            {row.status === "ACCEPTED" ? (
              <span className="res free">{NUMBER.format(row.removedReports ?? 0)}건 지움</span>
            ) : (
              <span className="res keep">받아들이지 않음</span>
            )}
          </span>
          <span className="c-by">
            {(row.adminId && adminNames[row.adminId]) ?? "관리자"} · {row.handledAt ? dayTimeLabel(row.handledAt) : ""}
          </span>
        </div>
      ))}
    </div>
  );
}

/** 위쪽 한 줄: 신청 전에 맛객 신고 화면에서 어떻게 처리됐는지입니다. */
function historyLine(appeal: AppealDetail, adminName: string | null): string {
  const decision = appeal.lastDecision;
  if (!decision) return "신고가 쌓여 자동으로 가려짐";
  const name = adminName ?? "관리자";
  const result = decision.result === "KEEP" ? "신고 맞음" : "문제 없음";
  return `${dayLabel(decision.handledAt)} ${name}${subjectParticle(name)} "${result}"으로 처리`;
}

const ORDINALS = ["첫", "두", "세", "네", "다섯"];

function ordinalLabel(ordinal: number): string {
  return `${ORDINALS[ordinal - 1] ?? NUMBER.format(ordinal)} 번째`;
}

/** 버튼 왼쪽의 흐린 안내입니다. 고른 신고를 지우면 몇 건이 남고 가림이 어떻게 되는지 미리 알려 줍니다. */
function outcomeText(
  outcome: { removed: number; remaining: number; willLift: boolean },
  isHidden: boolean,
  hideAt: number,
): string {
  if (outcome.removed === 0) return "해명된 신고를 고르면 지운 뒤 남는 신고 수를 알려 드려요.";
  const removed = NUMBER.format(outcome.removed);
  const remaining = NUMBER.format(outcome.remaining);
  if (!isHidden) return `고른 ${removed}건을 지우면 남은 신고는 ${remaining}건이에요.`;
  return outcome.willLift
    ? `고른 ${removed}건을 지우면 남은 신고는 ${remaining}건이라 ${NUMBER.format(hideAt)}건 아래가 되어 가림이 저절로 풀려요.`
    : `고른 ${removed}건을 지워도 남은 신고가 ${remaining}건이라 계속 가려져요.`;
}
