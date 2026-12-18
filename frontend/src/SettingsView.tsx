import { useCallback, useEffect, useState } from "react";
import { apiRequest, errorText } from "./api";
import { NUMBER, dayTimeLabel } from "./format";
import { POLICY_SUMMARY_MAX, POLICY_TITLE_MAX } from "./limits";
import { Loading } from "./listParts";
import {
  SETTINGS_API,
  forgetSettings,
  loadSettings,
  type SettingKey,
  type SettingRow,
  type SettingsView as SettingsData,
  type SubscriptionPlan,
} from "./settings";

/**
 * "운영 설정" 메뉴입니다(2026-12-17 사용자 요청: 비슷한 운영 값이 생기면 여기에 모아 관리). 신고 기준·피하고 싶은 조건 기준·알림 보관·
 * 운영자 정보·구독 상품·약관을 고칩니다. 값을 바꾸면 앱·서버가 모두 그 값을 쓰고(1분 안), 약관의 숫자·운영자 정보도 함께 바뀝니다
 * (맛다공 AdminSettingController·PolicyDocuments).
 */
const GROUPS: readonly { key: SettingRow["group"]; title: string; note: string }[] = [
  {
    key: "REPORT",
    title: "신고 기준",
    note: "서로 다른 사람이 신고한 수로 셉니다. 바꾸면 다음 신고·처리부터 새 기준으로 다시 세요.",
  },
  {
    key: "AVOID",
    title: "피하고 싶은 조건 기준",
    note: "공개 기록을 남긴 맛객이 이만큼 이상이고, 그중 이 비율 이상이 같은 조건을 고른 맛집을 그 조건을 피하는 사람의 지도·목록에서 빼요.",
  },
  { key: "NOTIFICATION", title: "알림", note: "" },
  { key: "OPERATOR", title: "운영자 정보", note: '약관에 들어가요. 비워 두면 약관에 "(준비 중)"으로 보여요.' },
];

export function SettingsView() {
  const [data, setData] = useState<SettingsData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    forgetSettings();
    try {
      setData(await loadSettings());
    } catch (failure) {
      setError(errorText(failure, "운영 설정을 불러오지 못했어요."));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <>
      <h1>운영 설정</h1>
      <p className="sub">
        서비스 운영 기준과 약관이에요. 바꾸면 앱에 바로(1분 안에) 반영되고, 약관의 숫자도 함께 바뀌어요.
      </p>
      {error && <p className="a-error">{error}</p>}
      {!data ? (
        !error && <Loading />
      ) : (
        <>
          <SettingsForm rows={data.settings} onSaved={load} />
          <PlansTable plans={data.plans} onSaved={load} />
          <PolicyEditor />
        </>
      )}
    </>
  );
}

/** 운영 설정 값들입니다. 바꾼 칸만 모아 한 번에 저장합니다(서버가 범위·짝 규칙을 함께 확인). */
function SettingsForm({ rows, onSaved }: { rows: SettingRow[]; onSaved: () => Promise<void> }) {
  const [draft, setDraft] = useState<Partial<Record<SettingKey, string>>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<{ kind: "error" | "done"; text: string } | null>(null);
  const valueOf = (row: SettingRow) => draft[row.key] ?? row.value;
  const changed = rows.filter((row) => draft[row.key] !== undefined && draft[row.key] !== row.value);

  const save = async () => {
    setIsSaving(true);
    setMessage(null);
    try {
      await apiRequest(
        SETTINGS_API,
        {
          method: "PUT",
          body: JSON.stringify({ values: Object.fromEntries(changed.map((row) => [row.key, valueOf(row)])) }),
        },
        "운영 설정을 저장하지 못했어요.",
      );
      setDraft({});
      await onSaved();
      setMessage({ kind: "done", text: "저장했어요. 앱에는 1분 안에 반영돼요." });
    } catch (failure) {
      setMessage({ kind: "error", text: errorText(failure, "운영 설정을 저장하지 못했어요.") });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section className="set">
      {GROUPS.map((group) => (
        <div className="set-g" key={group.key}>
          <h2>{group.title}</h2>
          {group.note && <p className="gray">{group.note}</p>}
          <div className="fields">
            {rows
              .filter((row) => row.group === group.key)
              .map((row) => {
                const isChanged = changed.includes(row);
                return (
                  <label key={row.key} className={isChanged ? "chg" : undefined}>
                    {row.label}
                    <span className="set-in">
                      <input
                        className="in2"
                        type={row.number ? "number" : "text"}
                        min={row.number ? row.min : undefined}
                        max={row.number ? row.max : undefined}
                        maxLength={row.number ? undefined : row.max}
                        value={valueOf(row)}
                        placeholder={row.number ? undefined : "준비 중"}
                        onChange={(event) => setDraft((current) => ({ ...current, [row.key]: event.target.value }))}
                      />
                      {row.unit && <em>{row.unit}</em>}
                    </span>
                    <small className="set-d">{row.description}</small>
                  </label>
                );
              })}
          </div>
        </div>
      ))}
      <div className="set-acts">
        {message && <span className={message.kind === "error" ? "a-error" : "gray"}>{message.text}</span>}
        <button
          className="btn pri"
          type="button"
          disabled={changed.length === 0 || isSaving}
          onClick={() => void save()}
        >
          {isSaving ? "저장하는 중…" : `바꾼 ${NUMBER.format(changed.length)}개 저장`}
        </button>
      </div>
    </section>
  );
}

/** 유료 구독 상품입니다. 기간마다 판매를 켜고 가격을 정합니다. 정식 결제 전이라 앱은 가격과 상관없이 "지금은 무료"로 받습니다. */
function PlansTable({ plans, onSaved }: { plans: SubscriptionPlan[]; onSaved: () => Promise<void> }) {
  return (
    <section className="set">
      <div className="set-g">
        <h2>구독 상품</h2>
        <p className="gray">
          판매를 켠 기간만 앱 구독 선택에 보여요. 하나만 켜면 고르는 칸 없이 그 기간으로 구독해요. 정식 결제 전이라
          지금은 요금을 받지 않아요.
        </p>
        <div className="tbl">
          <div className="tr th">
            <span className="c-pl">기간</span>
            <span className="c-pl">판매</span>
            <span className="c-pr">가격</span>
            <span className="c-ac"></span>
          </div>
          {plans.map((plan) => (
            <PlanRow key={plan.termMonths} plan={plan} onSaved={onSaved} />
          ))}
        </div>
      </div>
    </section>
  );
}

function PlanRow({ plan, onSaved }: { plan: SubscriptionPlan; onSaved: () => Promise<void> }) {
  const [price, setPrice] = useState(String(plan.priceAmt));
  const [onSale, setOnSale] = useState(plan.onSale);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isChanged = Number(price) !== plan.priceAmt || onSale !== plan.onSale;
  const isValid = price !== "" && Number.isInteger(Number(price)) && Number(price) >= 0;

  const save = async () => {
    setIsSaving(true);
    setError(null);
    try {
      await apiRequest(
        `/api/v1/matdagong/subscription-plans/${plan.termMonths}`,
        { method: "PUT", body: JSON.stringify({ priceAmt: Number(price), onSale }) },
        "구독 상품을 저장하지 못했어요.",
      );
      await onSaved();
    } catch (failure) {
      setError(errorText(failure, "구독 상품을 저장하지 못했어요."));
    } finally {
      // 저장한 뒤 다시 읽어도 같은 key의 줄이라 이 상태가 남으므로, 성공해도 "저장하는 중…"을 풉니다.
      setIsSaving(false);
    }
  };

  return (
    <div className="tr">
      <span className="c-pl">
        <b>{plan.termMonths}개월</b>
      </span>
      <span className="c-pl">
        <button className={`chip${onSale ? " on" : ""}`} type="button" onClick={() => setOnSale(!onSale)}>
          {onSale ? "판매 중" : "판매 안 함"}
        </button>
      </span>
      <span className="c-pr">
        <input className="in2" type="number" min={0} value={price} onChange={(event) => setPrice(event.target.value)} />
        원
      </span>
      <span className="c-ac">
        {error && <span className="a-error">{error}</span>}
        <button className="btn" type="button" disabled={!isChanged || !isValid || isSaving} onClick={() => void save()}>
          {isSaving ? "저장하는 중…" : "저장"}
        </button>
      </span>
    </div>
  );
}

type PolicyType = "terms" | "privacy";
type PolicyVersion = {
  versionNo: number;
  title: string;
  summary: string;
  body: string;
  effectiveDate: string | null;
  draft: boolean;
  registeredAt: string;
};
type PolicyEditorData = {
  latest: PolicyVersion;
  versions: PolicyVersion[];
  placeholders: { name: string; value: string }[];
};

/**
 * 이용약관·개인정보 처리방침입니다. 저장하면 새 판이 되고 앱은 가장 높은 판을 봅니다. 본문의 {{이름}} 자리는 운영 설정 값으로 바뀌어
 * 앱에 보입니다(숫자를 직접 쓰지 않아야 설정을 바꿀 때 약관도 함께 바뀜). 줄 앞 "## "는 조항 제목, "- "는 목록입니다.
 */
function PolicyEditor() {
  const [type, setType] = useState<PolicyType>("terms");
  const [data, setData] = useState<PolicyEditorData | null>(null);
  const [form, setForm] = useState<Omit<PolicyVersion, "versionNo" | "registeredAt"> | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<{ kind: "error" | "done"; text: string } | null>(null);

  const load = useCallback(async (next: PolicyType) => {
    setData(null);
    setForm(null);
    try {
      const loaded = await apiRequest<PolicyEditorData>(
        `/api/v1/matdagong/policies/${next}`,
        {},
        "약관을 불러오지 못했어요.",
      );
      setData(loaded);
      setForm(formOf(loaded.latest));
    } catch (failure) {
      setMessage({ kind: "error", text: errorText(failure, "약관을 불러오지 못했어요.") });
    }
  }, []);

  useEffect(() => {
    void load(type);
  }, [load, type]);

  const save = async () => {
    if (!form) return;
    setIsSaving(true);
    setMessage(null);
    try {
      const saved = await apiRequest<PolicyVersion>(
        `/api/v1/matdagong/policies/${type}`,
        { method: "POST", body: JSON.stringify({ ...form, effectiveDate: form.effectiveDate || null }) },
        "약관을 저장하지 못했어요.",
      );
      await load(type);
      setMessage({ kind: "done", text: `판 ${NUMBER.format(saved.versionNo)}로 저장했어요. 앱에 바로 보여요.` });
    } catch (failure) {
      setMessage({ kind: "error", text: errorText(failure, "약관을 저장하지 못했어요.") });
    } finally {
      setIsSaving(false);
    }
  };

  const isChanged = !!data && !!form && JSON.stringify(form) !== JSON.stringify(formOf(data.latest));

  return (
    <section className="set">
      <div className="set-g">
        <h2>약관</h2>
        <div className="bar">
          {(["terms", "privacy"] as const).map((item) => (
            <button
              key={item}
              className={`chip${type === item ? " on" : ""}`}
              type="button"
              onClick={() => {
                setMessage(null);
                setType(item);
              }}
            >
              {item === "terms" ? "이용약관" : "개인정보 처리방침"}
            </button>
          ))}
        </div>
        {!data || !form ? (
          message?.kind === "error" ? (
            <p className="a-error">{message.text}</p>
          ) : (
            <Loading />
          )
        ) : (
          <div className="pol">
            <div className="pol-main">
              <div className="fields">
                <label>
                  문서 이름
                  <input
                    className="in2"
                    value={form.title}
                    maxLength={POLICY_TITLE_MAX}
                    onChange={(event) => setForm({ ...form, title: event.target.value })}
                  />
                </label>
                <label>
                  시행일
                  <input
                    className="in2"
                    type="date"
                    value={form.effectiveDate ?? ""}
                    onChange={(event) => setForm({ ...form, effectiveDate: event.target.value || null })}
                  />
                  <small className="set-d">비우면 "정식 출시일"로 보여요.</small>
                </label>
              </div>
              <label className="pol-l">
                한 줄 안내
                <input
                  className="in2"
                  value={form.summary}
                  maxLength={POLICY_SUMMARY_MAX}
                  onChange={(event) => setForm({ ...form, summary: event.target.value })}
                />
              </label>
              <label className="pol-l">
                본문
                <textarea value={form.body} onChange={(event) => setForm({ ...form, body: event.target.value })} />
              </label>
              <div className="set-acts">
                <label className="pol-ck">
                  <input
                    type="checkbox"
                    checked={form.draft}
                    onChange={(event) => setForm({ ...form, draft: event.target.checked })}
                  />
                  초안(앱에 "법률 검토 전 초안" 안내가 붙어요)
                </label>
                {message && <span className={message.kind === "error" ? "a-error" : "gray"}>{message.text}</span>}
                <button className="btn pri" type="button" disabled={!isChanged || isSaving} onClick={() => void save()}>
                  {isSaving ? "저장하는 중…" : "새 판으로 저장"}
                </button>
              </div>
            </div>
            <aside className="pol-side">
              <h3>쓸 수 있는 자리</h3>
              <p className="gray">본문에 그대로 쓰면 앱에서 지금 값으로 바뀌어요.</p>
              <ul className="pol-ph">
                {data.placeholders.map((item) => (
                  <li key={item.name}>
                    <code>{`{{${item.name}}}`}</code>
                    <span>{item.value}</span>
                  </li>
                ))}
              </ul>
              <h3>지난 판</h3>
              <ul className="pol-v">
                {data.versions.map((version) => (
                  <li key={version.versionNo}>
                    <span>
                      판 {NUMBER.format(version.versionNo)}
                      {version.draft ? " · 초안" : ""}
                      <small>{dayTimeLabel(version.registeredAt)}</small>
                    </span>
                    <button className="lnk" type="button" onClick={() => setForm(formOf(version))}>
                      불러오기
                    </button>
                  </li>
                ))}
              </ul>
            </aside>
          </div>
        )}
      </div>
    </section>
  );
}

function formOf(version: PolicyVersion): Omit<PolicyVersion, "versionNo" | "registeredAt"> {
  return {
    title: version.title,
    summary: version.summary,
    body: version.body,
    effectiveDate: version.effectiveDate,
    draft: version.draft,
  };
}
