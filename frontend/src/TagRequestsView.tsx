import { useEffect, useState } from "react";
import { apiRequest, errorText } from "./api";
import { NUMBER, dayTimeLabel, daysAgo } from "./format";
import { TAG_REJECT_NOTE_MAX } from "./limits";
import { Loading, MoreBar, SearchBox, statusParams, usePagedList, withoutRow, type ListPage } from "./listParts";
import type { Summary } from "./menus";
import { GroupSelect, groupLabel, type TagGroup } from "./tagParts";

/**
 * "태그 요청" 메뉴입니다(관리자 시안 2026-12-16). 같은 이름의 요청은 한 줄로 묶습니다. 분류는 신청한 대로 골라져 있고, 바꾼 뒤
 * 승인하면 바꾼 분류로 들어갑니다. 매장 이용 정보 제안은 늘 매장 이용 태그로 들어가 분류를 바꾸지 않고(쓰는 곳·하나만 고르기
 * 짝은 "태그 관리"에서 정함, 맛다공 TagRequestModeration), 승인·거절 모두 신청한 사람에게 앱 알림이 갑니다. 이미 사전에 있는
 * 이름(exists)은 승인해도 사전은 그대로라 줄에 "이미 있는 태그"를 붙여 알립니다.
 */
type Status = "PENDING" | "APPROVED" | "REJECTED";

type TagRequestRow = {
  groupId: string;
  requestType: "TAG" | "PLACE_INFO";
  tagName: string;
  tagGroup: TagGroup;
  otherGroups: Partial<Record<TagGroup, number>>;
  requesters: number;
  reasons: string[];
  requestedAt: string;
  /** 같은 이름의 태그가 이미 사전에 있습니다(승인하면 신청한 사람에게 알림만 가고 사전은 그대로). */
  exists: boolean;
  reviewNote: string | null;
  reviewerId: string | null;
  reviewedAt: string | null;
};

const API = "/api/v1/matdagong/tag-requests";

const CHIPS: readonly { value: Status; label: string }[] = [
  { value: "PENDING", label: "기다리는 요청" },
  { value: "APPROVED", label: "승인" },
  { value: "REJECTED", label: "거절" },
];

export function TagRequestsView({ onCountsChanged }: { onCountsChanged: () => Promise<Summary | null> }) {
  const [status, setStatus] = useState<Status>("PENDING");
  const [query, setQuery] = useState("");
  const list = usePagedList<TagRequestRow, ListPage<TagRequestRow, Status>>(
    API,
    statusParams(status, "PENDING", query),
    (row) => row.reviewerId,
  );
  const counts = list.lastPage?.counts;
  const { page, setPage, load } = list;
  const [rejecting, setRejecting] = useState<TagRequestRow | null>(null);

  useEffect(() => {
    void load(null);
  }, [load]);

  const onDecided = (groupId: string, result: Status) => {
    setRejecting(null);
    setPage((previous) => withoutRow(previous, (row) => row.groupId === groupId, "PENDING", result));
    void onCountsChanged();
  };

  const changeStatus = (next: Status) => {
    if (next === status) return;
    setPage(null);
    setStatus(next);
  };

  const rows = page?.items ?? [];
  return (
    <>
      <h1>태그 요청</h1>
      <p className="sub">
        {status === "PENDING"
          ? "같은 이름의 요청은 한 줄로 묶어요. 분류는 신청한 대로 골라져 있고, 잘못 골랐으면 바꾼 뒤 승인하면 바꾼 분류로 들어가요."
          : "처리한 요청은 여기로 옮겨져요. 최근에 처리한 것부터 보이고, 태그 이름으로 찾을 수 있어요."}
      </p>
      <div className="bar">
        {CHIPS.map((chip) => (
          <button
            key={chip.value}
            className={`chip${status === chip.value ? " on" : ""}`}
            type="button"
            onClick={() => changeStatus(chip.value)}
          >
            {chip.label} {counts ? NUMBER.format(counts[chip.value]) : ""}
          </button>
        ))}
        <span className="sp"></span>
        {status === "PENDING" ? (
          <span className="sort">먼저 온 요청부터 ↓</span>
        ) : (
          <SearchBox onSearch={setQuery} placeholder="태그 이름으로 찾기" />
        )}
      </div>
      {list.error && <p className="a-error">{list.error}</p>}
      {!page && list.isLoading && <Loading />}
      {page &&
        (rows.length === 0 ? (
          <p className="a-empty">
            {status === "PENDING"
              ? "기다리는 태그 요청이 없어요."
              : query.trim()
                ? "찾는 태그가 없어요."
                : "처리한 요청이 없어요."}
          </p>
        ) : status === "PENDING" ? (
          <div className="tbl open">
            {rows.map((row) => (
              <RequestRow
                key={row.groupId}
                row={row}
                onApproved={() => onDecided(row.groupId, "APPROVED")}
                onReject={() => setRejecting(row)}
              />
            ))}
          </div>
        ) : (
          <HandledTable rows={rows} adminNames={list.adminNames} />
        ))}
      {page && (
        <MoreBar
          page={page}
          unit="건"
          total={page.counts[status]}
          isLoading={list.isLoading}
          onMore={() => void load(page.lastPosition)}
        />
      )}
      {rejecting && (
        <RejectSheet
          row={rejecting}
          onClose={() => setRejecting(null)}
          onDone={() => onDecided(rejecting.groupId, "REJECTED")}
        />
      )}
    </>
  );
}

/** 기다리는 요청 한 줄입니다. 매장 이용 정보 제안은 분류를 바꿀 수 없습니다. */
function RequestRow({
  row,
  onApproved,
  onReject,
}: {
  row: TagRequestRow;
  onApproved: () => void;
  onReject: () => void;
}) {
  const [group, setGroup] = useState<TagGroup>(row.tagGroup);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // 매장 이용 태그는 다른 분류와 오가지 않아 분류 칸을 잠급니다.
  const isVisit = row.requestType === "PLACE_INFO" || row.tagGroup === "VISIT";

  const approve = async () => {
    setIsSaving(true);
    setError(null);
    try {
      await apiRequest(
        `${API}/${row.groupId}/decision`,
        { method: "POST", body: JSON.stringify({ approve: true, tagGroup: group }) },
        "승인하지 못했어요.",
      );
      onApproved();
    } catch (failure) {
      setError(errorText(failure, "승인하지 못했어요."));
      setIsSaving(false);
    }
  };

  return (
    <div className="tag">
      <span className="tn" title={row.tagName}>
        {row.tagName}
      </span>
      {/* 칸 폭을 줄마다 맞추려고 이미 있는 태그가 아니어도 빈 칸을 둡니다. */}
      <span className="tk">{row.exists && "이미 있는 태그"}</span>
      <GroupSelect
        value={group}
        marked={isVisit ? undefined : row.tagGroup}
        note={isVisit ? "매장 이용 태그로 넣어요" : otherGroupNote(row.otherGroups)}
        isDisabled={isVisit}
        onChange={setGroup}
      />
      <span className="tc">
        요청 {NUMBER.format(row.requesters)}명<small>처음 요청 {daysAgo(row.requestedAt)}</small>
      </span>
      <span className="tw" title={row.reasons.join("\n")}>
        {error ? <span className="a-error">{error}</span> : reasonLine(row)}
      </span>
      <button className="btn" type="button" disabled={isSaving} onClick={onReject}>
        거절
      </button>
      <button className="btn pri" type="button" disabled={isSaving} onClick={() => void approve()}>
        승인
      </button>
    </div>
  );
}

/** 거절 사유를 적는 창입니다. 사유는 적지 않아도 되고, 적으면 알림과 앱 "내 제안"에 보여요. */
function RejectSheet({ row, onClose, onDone }: { row: TagRequestRow; onClose: () => void; onDone: () => void }) {
  const [note, setNote] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setIsSaving(true);
    setError(null);
    try {
      await apiRequest(
        `${API}/${row.groupId}/decision`,
        { method: "POST", body: JSON.stringify({ approve: false, note: note.trim() || null }) },
        "거절하지 못했어요.",
      );
      onDone();
    } catch (failure) {
      setError(errorText(failure, "거절하지 못했어요."));
      setIsSaving(false);
    }
  };

  return (
    <div className="sheet">
      <div className="dim" onClick={onClose} />
      <div className="modal reply">
        <div className="body">
          <h2>'{row.tagName}' 요청 거절</h2>
          <div className="sum">
            <b>요청한 {NUMBER.format(row.requesters)}명에게 알림이 가요</b>
          </div>
          <textarea
            value={note}
            maxLength={TAG_REJECT_NOTE_MAX}
            placeholder="거절하는 이유를 적어 주세요(적지 않아도 돼요)"
            onChange={(event) => setNote(event.target.value)}
          />
          <p className="gray">적은 이유는 앱 알림과 "내 제안"에 보여요.</p>
          {error && <p className="a-error">{error}</p>}
          <div className="acts">
            <button className="btn" type="button" onClick={onClose}>
              취소
            </button>
            <button className="btn pri" type="button" disabled={isSaving} onClick={() => void submit()}>
              거절하고 알리기
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function HandledTable({ rows, adminNames }: { rows: TagRequestRow[]; adminNames: Record<string, string> }) {
  return (
    <div className="tbl">
      <div className="tr th">
        <span className="c-nm">태그</span>
        <span className="c-res">분류</span>
        <span className="c-res">요청</span>
        <span className="c-rs">안내</span>
        <span className="c-by">처리한 사람 · 때</span>
      </div>
      {rows.map((row) => (
        <div className="tr" key={row.groupId}>
          <span className="c-nm" title={row.tagName}>
            {row.tagName}
          </span>
          <span className="c-res">{groupLabel(row.tagGroup)}</span>
          <span className="c-res">요청 {NUMBER.format(row.requesters)}명</span>
          <span className="c-rs" title={row.reviewNote ?? undefined}>
            {row.reviewNote ?? "—"}
          </span>
          <span className="c-by">
            {(row.reviewerId && adminNames[row.reviewerId]) ?? "관리자"} ·{" "}
            {row.reviewedAt ? dayTimeLabel(row.reviewedAt) : ""}
          </span>
        </div>
      ))}
    </div>
  );
}

/** 시안 "1명은 '누구와·언제'로 신청"입니다. 다른 분류가 여럿이면 가장 많은 것 하나만 씁니다. */
function otherGroupNote(otherGroups: Partial<Record<TagGroup, number>>): string | undefined {
  const [top] = Object.entries(otherGroups).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0));
  if (!top) return undefined;
  return `${NUMBER.format(top[1] ?? 0)}명은 '${groupLabel(top[0] as TagGroup)}'로 신청`;
}

/** 시안 '"혼자 가도 눈치 안 보이는 곳…" 외 6건'입니다. 마우스를 올리면 모든 이유가 보입니다. */
function reasonLine(row: TagRequestRow): string {
  const others = row.requesters - 1;
  const first = row.reasons[0] ? `"${row.reasons[0]}"` : "적은 이유 없음";
  return others > 0 ? `${first} 외 ${NUMBER.format(others)}건` : first;
}
