import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "./api";
import { NUMBER, dateLabel, dayLabel, dayTimeLabel, daysAgo, joinedLabel } from "./format";
import { KIND_LABELS, REASONS, type BlockReason, type PhotoKind } from "./photoParts";
import { Avatar, Loading, SearchBox, errorText, type ListPage } from "./reportParts";

/**
 * "사용자 관리" 메뉴입니다(관리자 시안 2026-12-16). 맛객 목록·상세는 맛다공 서버(AdminUserController)에서, 로그인 방법·이메일·막힌
 * 범위·관리자 여부는 공통 로그인 서버(관리자 서버 /api/v1/accounts → dagong-auth AdminAccountController)에서 받아 합칩니다.
 * 계정 막기·풀기는 관리자 서버가 두 서버에 차례로 맡깁니다(/api/v1/users/{id}/block).
 */
type UserFilter = "ALL" | "HIDDEN" | "BLOCKED";

type UserRow = {
  accountId: string;
  nickname: string;
  avatarUrl: string | null;
  joinedAt: string;
  lastSeenAt: string | null;
  isHidden: boolean;
  isBlocked: boolean;
};

type HistoryItem = {
  type: "REPORT" | "BLOCK" | "APPEAL" | "PHOTO" | "HIDE" | "ADMIN";
  action: string;
  reason: string | null;
  memo: string | null;
  adminId: string | null;
  at: string;
};

type UserDetail = {
  accountId: string;
  nickname: string;
  avatarUrl: string | null;
  joinedAt: string;
  lastSeenAt: string | null;
  lastDevice: DeviceKind | null;
  hiddenAt: string | null;
  blockedAt: string | null;
  subscribers: number;
  openReports: number;
  appeals: number;
  lastAppealStatus: "PENDING" | "REJECTED" | "ACCEPTED" | null;
  publicRecords: number;
  history: HistoryItem[];
};

type BlockScope = "MATDAGONG" | "ALL";

/** 공통 로그인 서버의 계정 정보입니다(dagong-auth AdminAccountService.AccountInfo). */
type AccountInfo = {
  accountId: string;
  loginProviders: string[];
  maskedEmail: string | null;
  blockScope: BlockScope | null;
  blockedAt: string | null;
  blockReason: string | null;
  lastLoginAt: string | null;
  isAdmin: boolean;
};

/** 공통 로그인 서버의 계정 조치 이력입니다. 막기·풀기는 맛다공 처리 내역에도 있어 관리자 권한만 합칩니다. */
type AccountAction = {
  actionCd: string;
  svcCd: string | null;
  reason: string | null;
  adminId: string;
  actionAt: string;
};

export type DeviceKind = "ANDROID" | "IOS" | "PC";

/** 기기 이름입니다(관리자 시안). 사용자 현황(StatsView)도 씁니다. 맛다공 UserActivityRecorder.DeviceKind와 같은 값입니다. */
export const DEVICE_LABELS: Record<DeviceKind, string> = { ANDROID: "안드로이드", IOS: "아이폰", PC: "PC 웹" };

const API = "/api/v1/matdagong/users";
const FILTER_LABELS: Record<UserFilter, string> = { ALL: "전체", HIDDEN: "가려진 맛객", BLOCKED: "막은 계정" };
const SCOPE_LABELS: Record<BlockScope, string> = { MATDAGONG: "맛다공만", ALL: "다공 전체" };
const APPEAL_LABELS = { PENDING: "확인 중", REJECTED: "받아들이지 않음", ACCEPTED: "받아들임" } as const;
const PHOTO_NAMES: Record<PhotoKind, string> = {
  RECORD: KIND_LABELS.RECORD,
  MENU: KIND_LABELS.MENU,
  AVATAR: "프로필 사진",
  COVER: "배경 사진",
};

export function UsersView({ myAccountId }: { myAccountId: string | null }) {
  const [filter, setFilter] = useState<UserFilter>("ALL");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState<ListPage<UserRow, UserFilter> | null>(null);
  const [counts, setCounts] = useState<Record<UserFilter, number> | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /**
   * 한 묶음을 읽습니다. "@"가 들어간 글자는 이메일로 보고 공통 로그인 서버에서 찾은 계정만 맛다공 목록에서 거릅니다(가입할 때
   * 이메일을 적은 사람만 찾아짐). 나머지는 닉네임 일부로 찾습니다.
   */
  const load = useCallback(
    async (cursor: string | null) => {
      setIsLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({ filter });
        const text = query.trim();
        if (text.includes("@")) {
          const ids = await apiRequest<string[]>(`/api/v1/accounts/search?email=${encodeURIComponent(text)}`);
          if (ids.length === 0) {
            setPage({
              items: [],
              lastPosition: null,
              hasMore: false,
              counts: { ALL: 0, HIDDEN: 0, BLOCKED: 0 },
              pageSize: 20,
            });
            setCounts({ ALL: 0, HIDDEN: 0, BLOCKED: 0 });
            return;
          }
          params.set("ids", ids.join(","));
        } else if (text) {
          params.set("q", text);
        }
        if (cursor) params.set("cursor", cursor);
        const next = await apiRequest<ListPage<UserRow, UserFilter>>(
          `${API}?${params}`,
          {},
          "목록을 불러오지 못했어요.",
        );
        setPage((previous) => (cursor && previous ? { ...next, items: [...previous.items, ...next.items] } : next));
        setCounts(next.counts);
      } catch (failure) {
        setError(errorText(failure, "목록을 불러오지 못했어요."));
      } finally {
        setIsLoading(false);
      }
    },
    [filter, query],
  );

  useEffect(() => {
    void load(null);
  }, [load]);

  const rows = page?.items ?? [];
  const selected = rows.find((row) => row.accountId === selectedId) ?? rows[0] ?? null;

  const changeFilter = (next: UserFilter) => {
    if (next === filter) return;
    setPage(null);
    setFilter(next);
  };

  return (
    <>
      <h1>사용자 관리</h1>
      <p className="sub">
        닉네임이나 이메일로 사용자를 찾아 상태를 보고, 계정을 막거나 풀어요. 막으면 그 사용자는 로그인해도 들어오지
        못해요.
      </p>
      <div className="bar v-users-search">
        <SearchBox placeholder="닉네임 · 이메일로 찾기" onSearch={setQuery} />
        {(Object.keys(FILTER_LABELS) as UserFilter[]).map((key) => (
          <button
            key={key}
            className={`chip${filter === key ? " on" : ""}`}
            type="button"
            onClick={() => changeFilter(key)}
          >
            {FILTER_LABELS[key]} {counts ? NUMBER.format(counts[key]) : ""}
          </button>
        ))}
      </div>
      {error && <p className="a-error">{error}</p>}
      {!page && isLoading && <Loading />}
      {page &&
        (rows.length === 0 ? (
          <p className="a-empty">{query.trim() ? "찾는 사용자가 없어요." : "사용자가 없어요."}</p>
        ) : (
          <div className="split">
            <div className="list">
              {rows.map((row) => (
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
                      {joinedLabel(row.joinedAt)} · 마지막 사용 {row.lastSeenAt ? daysAgo(row.lastSeenAt) : "기록 없음"}
                    </div>
                  </div>
                  <StatusPill row={row} />
                </button>
              ))}
              {page.hasMore && (
                <button className="btn" type="button" disabled={isLoading} onClick={() => void load(page.lastPosition)}>
                  더 보기
                </button>
              )}
            </div>
            {selected && (
              <UserDetailPanel
                key={selected.accountId}
                accountId={selected.accountId}
                myAccountId={myAccountId}
                onChanged={() => void load(null)}
              />
            )}
          </div>
        ))}
    </>
  );
}

function StatusPill({ row }: { row: UserRow }) {
  if (row.isBlocked) return <span className="st blk">막음</span>;
  if (row.isHidden) return <span className="st hid">가려짐</span>;
  return <span className="st done">정상</span>;
}

function UserDetailPanel({
  accountId,
  myAccountId,
  onChanged,
}: {
  accountId: string;
  myAccountId: string | null;
  onChanged: () => void;
}) {
  const [detail, setDetail] = useState<UserDetail | null>(null);
  const [account, setAccount] = useState<AccountInfo | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [adminNames, setAdminNames] = useState<Record<string, string>>({});
  const [sheet, setSheet] = useState<"block" | "unblock" | "grant" | "revoke" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [user, accounts, actions] = await Promise.all([
        apiRequest<UserDetail>(`${API}/${accountId}`, {}, "사용자 정보를 불러오지 못했어요."),
        apiRequest<AccountInfo[]>(`/api/v1/accounts?ids=${accountId}`, {}, "계정 정보를 불러오지 못했어요."),
        apiRequest<AccountAction[]>(`/api/v1/accounts/${accountId}/actions`, {}, "계정 기록을 불러오지 못했어요."),
      ]);
      const merged = [
        ...user.history,
        ...actions
          .filter((item) => item.actionCd === "GRANT_ADMIN" || item.actionCd === "REVOKE_ADMIN")
          .map(
            (item): HistoryItem => ({
              type: "ADMIN",
              action: item.actionCd,
              reason: null,
              memo: null,
              adminId: item.adminId,
              at: item.actionAt,
            }),
          ),
      ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
      setDetail(user);
      setAccount(accounts[0] ?? null);
      setHistory(merged);
      const adminIds = [...new Set(merged.flatMap((item) => item.adminId ?? []))];
      if (adminIds.length > 0) {
        setAdminNames(await apiRequest<Record<string, string>>(`/api/v1/accounts/names?ids=${adminIds.join(",")}`));
      }
    } catch (failure) {
      setError(errorText(failure, "사용자 정보를 불러오지 못했어요."));
    }
  }, [accountId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!detail) {
    return <div className="detail">{error ? <p className="a-error">{error}</p> : <Loading />}</div>;
  }
  const isMe = accountId === myAccountId;
  // 맛다공 쪽만 막힌 채 남은 경우(풀기 두 번째 단계 실패)도 "막기 풀기"로 다시 풀 수 있게 둘 다 봅니다.
  const isBlocked = account?.blockScope != null || detail.blockedAt !== null;
  // 공통 계정이 없는 맛객(개발 DB에 직접 넣은 시험 맛객)은 막기·권한 버튼을 숨깁니다. 실제 가입자는 늘 공통 계정이 있습니다.
  const canManage = account !== null && !isMe;
  const info = [
    account?.loginProviders.map((provider) => provider.toLowerCase()).join(" · ") || null,
    account?.maskedEmail,
  ]
    .filter(Boolean)
    .join(" · ");
  const onDone = () => {
    setSheet(null);
    void load();
    onChanged();
  };

  return (
    <div className="detail">
      <div className="dhead">
        <Avatar url={detail.avatarUrl} />
        <div className="rtext">
          <div className="nm">{detail.nickname}</div>
          <div className="in">
            {info && `${info} · `}
            {dateLabel(detail.joinedAt)} 가입
          </div>
        </div>
        <div className="num">
          <div>
            <b>{NUMBER.format(detail.publicRecords)}곳</b>공개 기록
          </div>
          <div>
            <b>{NUMBER.format(detail.subscribers)}명</b>구독자
          </div>
          <div>
            <b>{NUMBER.format(detail.openReports)}건</b>남은 신고
          </div>
        </div>
      </div>
      <div className="dbody">
        <div className="kv">
          <div>
            <span>상태</span>
            {detail.blockedAt ? (
              <b className="red">막아서 가려짐 · {dateLabel(detail.blockedAt)}부터</b>
            ) : detail.hiddenAt ? (
              <b className="red">신고로 가려짐 · {dateLabel(detail.hiddenAt)}부터</b>
            ) : (
              <b>정상</b>
            )}
          </div>
          <div>
            <span>마지막 사용</span>
            <b>
              {detail.lastSeenAt
                ? `${dayTimeLabel(detail.lastSeenAt)}${detail.lastDevice ? ` · ${DEVICE_LABELS[detail.lastDevice]}` : ""}`
                : "쓴 기록 없음"}
            </b>
          </div>
          <div>
            <span>이의 신청</span>
            <b>
              {detail.appeals === 0
                ? "없음"
                : `${NUMBER.format(detail.appeals)}번${detail.lastAppealStatus ? ` · ${APPEAL_LABELS[detail.lastAppealStatus]}` : ""}`}
            </b>
          </div>
          <div>
            <span>계정</span>
            {!account ? (
              <b>공통 계정 없음</b>
            ) : account.blockScope ? (
              <b className="red">
                {SCOPE_LABELS[account.blockScope]} 막음{account.blockedAt && ` · ${dateLabel(account.blockedAt)}부터`}
              </b>
            ) : (
              <b>{account.isAdmin ? "정상 · 관리자" : "정상"}</b>
            )}
          </div>
        </div>
        <div className="sec">처리 내역</div>
        {history.length === 0 ? (
          <p className="gray">처리한 일이 없어요.</p>
        ) : (
          history.map((item, index) => (
            <div className="rep" key={`${item.type}-${item.at}-${index}`}>
              <span className="why gray2">{historyTag(item)}</span>
              <div className="memo">
                {historyText(item)}
                <small>
                  {item.adminId ? `${adminNames[item.adminId] ?? "관리자"} · ` : ""}
                  {dayLabel(item.at)}
                </small>
              </div>
            </div>
          ))
        )}
      </div>
      {error && <p className="a-error">{error}</p>}
      <div className="acts">
        <a className="btn" href="#reports">
          신고 보기
        </a>
        <span className="grow"></span>
        {canManage &&
          (account.isAdmin ? (
            <button className="btn" type="button" onClick={() => setSheet("revoke")}>
              관리자 권한 빼기
            </button>
          ) : (
            !isBlocked && (
              <button className="btn" type="button" onClick={() => setSheet("grant")}>
                관리자 권한 주기
              </button>
            )
          ))}
        {isBlocked ? (
          <button className="btn" type="button" onClick={() => setSheet("unblock")}>
            막기 풀기
          </button>
        ) : (
          canManage &&
          !account.isAdmin && (
            <button className="btn red" type="button" onClick={() => setSheet("block")}>
              계정 막기
            </button>
          )
        )}
      </div>
      {sheet === "block" && <BlockSheet detail={detail} onClose={() => setSheet(null)} onDone={onDone} />}
      {sheet === "unblock" && (
        <ConfirmSheet
          title={`${detail.nickname} 계정 막기를 풀까요?`}
          text="풀면 다시 로그인할 수 있고, 프로필과 기록이 다른 사람에게 다시 보여요. 신고로 가려진 것은 그대로예요."
          action="막기 풀기"
          request={() => apiRequest(`/api/v1/users/${accountId}/unblock`, { method: "POST" }, "풀지 못했어요.")}
          onClose={() => setSheet(null)}
          onDone={onDone}
        />
      )}
      {sheet === "grant" && (
        <ConfirmSheet
          title={`${detail.nickname}에게 관리자 권한을 줄까요?`}
          text="관리자 화면에 들어와 사진 가리기·신고 처리·계정 막기를 모두 할 수 있게 돼요. 받은 사람이 다시 로그인하면 들어올 수 있어요."
          action="권한 주기"
          request={() => apiRequest(`/api/v1/accounts/${accountId}/admin`, { method: "PUT" }, "권한을 주지 못했어요.")}
          onClose={() => setSheet(null)}
          onDone={onDone}
        />
      )}
      {sheet === "revoke" && (
        <ConfirmSheet
          title={`${detail.nickname}의 관리자 권한을 뺄까요?`}
          text="빼면 30초 안에 관리자 화면에서 나가져요. 맛다공 앱은 그대로 쓸 수 있어요."
          action="권한 빼기"
          request={() =>
            apiRequest(`/api/v1/accounts/${accountId}/admin`, { method: "DELETE" }, "권한을 빼지 못했어요.")
          }
          onClose={() => setSheet(null)}
          onDone={onDone}
        />
      )}
    </div>
  );
}

/** 막기 창입니다(관리자 시안 userblock). 이유는 사용자에게 보이지 않고 처리 내역에만 남습니다. */
function BlockSheet({ detail, onClose, onDone }: { detail: UserDetail; onClose: () => void; onDone: () => void }) {
  const [scope, setScope] = useState<BlockScope>("MATDAGONG");
  const [reason, setReason] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setIsSaving(true);
    setError(null);
    try {
      await apiRequest(
        `/api/v1/users/${detail.accountId}/block`,
        { method: "POST", body: JSON.stringify({ scope, reason: reason.trim() }) },
        "막지 못했어요.",
      );
      onDone();
    } catch (failure) {
      setError(errorText(failure, "막지 못했어요."));
      setIsSaving(false);
    }
  };

  return (
    <div className="sheet">
      <div className="dim" onClick={onClose} />
      <div className="modal reply">
        <div className="body">
          <h2>{detail.nickname} 계정을 막을까요?</h2>
          <p className="mi">
            막으면 로그인해도 들어오지 못하고, 프로필과 기록은 다른 사람에게 보이지 않아요. 나중에 풀 수 있어요.
          </p>
          {(["MATDAGONG", "ALL"] as const).map((value) => (
            <button
              key={value}
              type="button"
              className={`opt${scope === value ? " on" : ""}`}
              onClick={() => setScope(value)}
            >
              <i></i>
              {value === "MATDAGONG" ? "맛다공만 막기" : "다공 전체 막기"}
              {value === "ALL" && <span className="opt-note">여다공까지</span>}
            </button>
          ))}
          <textarea
            value={reason}
            maxLength={500}
            placeholder="막는 이유를 적어 주세요"
            onChange={(event) => setReason(event.target.value)}
          />
          <p className="gray">막은 이유는 사용자에게 보이지 않고 관리자만 봐요.</p>
          {error && <p className="a-error">{error}</p>}
          <div className="acts">
            <button className="btn" type="button" onClick={onClose}>
              취소
            </button>
            <button
              className="btn pri"
              type="button"
              disabled={!reason.trim() || isSaving}
              onClick={() => void submit()}
            >
              계정 막기
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function ConfirmSheet({
  title,
  text,
  action,
  request,
  onClose,
  onDone,
}: {
  title: string;
  text: string;
  action: string;
  request: () => Promise<unknown>;
  onClose: () => void;
  onDone: () => void;
}) {
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    setIsSaving(true);
    setError(null);
    try {
      await request();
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
          <h2>{title}</h2>
          <p className="mi">{text}</p>
          {error && <p className="a-error">{error}</p>}
          <div className="acts">
            <button className="btn" type="button" onClick={onClose}>
              취소
            </button>
            <button className="btn pri" type="button" disabled={isSaving} onClick={() => void submit()}>
              {action}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function historyTag(item: HistoryItem): string {
  switch (item.type) {
    case "REPORT":
      return "신고";
    case "PHOTO":
      return "사진";
    case "HIDE":
      return "가림";
    case "APPEAL":
      return "이의";
    case "BLOCK":
      return item.action === "UNBLOCK" ? "풀기" : "막기";
    case "ADMIN":
      return "권한";
  }
}

/** 처리 내역 한 줄의 글입니다(관리자 시안: "신고 맞음"으로 처리, 기록 사진 1장 가림 · 광고·홍보 등). */
function historyText(item: HistoryItem): string {
  switch (item.type) {
    case "REPORT":
      return item.action === "KEEP" ? '"신고 맞음"으로 처리' : '"문제 없음"으로 처리';
    case "PHOTO": {
      const reason = REASONS.find((entry) => entry.value === (item.reason as BlockReason))?.label;
      return `${PHOTO_NAMES[item.action as PhotoKind] ?? "사진"} 1장 가림${reason ? ` · ${reason}` : ""}`;
    }
    case "HIDE":
      return "신고가 쌓여 자동으로 가려짐";
    case "APPEAL":
      return item.action === "ACCEPT" ? "이의 신청을 받아들임" : "이의 신청을 받아들이지 않음";
    case "BLOCK":
      return item.action === "UNBLOCK"
        ? "막은 계정을 풂"
        : `${SCOPE_LABELS[item.reason as BlockScope] ?? ""} 막음${item.memo ? ` · ${item.memo}` : ""}`;
    case "ADMIN":
      return item.action === "GRANT_ADMIN" ? "관리자 권한을 줌" : "관리자 권한을 뺌";
  }
}
