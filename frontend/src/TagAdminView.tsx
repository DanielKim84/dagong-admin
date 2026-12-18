import { useCallback, useEffect, useState } from "react";
import { apiRequest, errorText } from "./api";
import { ConfirmSheet } from "./ConfirmSheet";
import { NUMBER } from "./format";
import { TAG_LIMIT_MAX, TAG_LIMIT_MIN, TAG_NAME_MAX } from "./limits";
import { Loading } from "./listParts";
import { ChoiceSelect, GroupSelect, TAG_GROUPS, groupLabel, type TagGroup } from "./tagParts";

/**
 * "태그 관리" 메뉴입니다(관리자 시안 2026-12-16). 태그 사전 전체를 분류마다 보고, 직접 더하거나 이름·분류·순서를 바꿉니다.
 * 이미 쓰는 태그는 지우지 않고 숨기고(새로 고를 수만 없고 붙어 있던 건 그대로), 아무도 안 쓴 태그만 지웁니다. 매장 이용 태그는
 * 분류 대신 쓰는 곳(visitRole)과 하나만 고르기 짝(pickOneKey)을 고칩니다. 앱 기록하기·발견 필터·피하고 싶은 조건이 모두 이 사전을
 * 읽습니다(맛다공 TasteTagDictionary, 2026-12-17). 분류마다 고를 수 있는 수(프로필·기록)도 여기서 고칩니다(LimitBar, 맛다공 TagGroupLimits).
 */
type VisitRole = "SEEK" | "AVOID" | "BOTH";
type DictionaryTag = {
  tagId: number;
  name: string;
  tagGroup: TagGroup;
  /** 매장 이용 태그만 있습니다. */
  visitRole: VisitRole | null;
  /** 하나만 고르기 묶음입니다. 같은 값끼리 기록 하나에 하나만 고릅니다(없으면 null). */
  pickOneKey: string | null;
  hidden: boolean;
  profiles: number;
  records: number;
};

/** 분류 하나에서 고를 수 있는 수입니다. 매장 이용은 profileMax가 피하고 싶은 조건 수입니다. */
type GroupLimit = { tagGroup: TagGroup; profileMax: number; recordMax: number };
type Dictionary = { groups: GroupLimit[]; tags: DictionaryTag[] };

const API = "/api/v1/matdagong/taste-tags";
/** 매장 이용 태그가 앱 어디에 보이는지입니다. 기록하기에는 늘 보입니다(맛다공 TasteTagModels.VisitRole, 앱 models/tasteTags.ts). */
const VISIT_ROLES: readonly { value: VisitRole; label: string; mark: string }[] = [
  { value: "SEEK", label: "찾을 때", mark: "발견 필터" },
  { value: "AVOID", label: "피할 때", mark: "피하고 싶은 조건" },
  { value: "BOTH", label: "둘 다", mark: "발견 필터 · 피하고 싶은 조건" },
];
type TagChange = { name?: string; tagGroup?: TagGroup; hidden?: boolean; visitRole?: VisitRole };

export function TagAdminView() {
  const [tags, setTags] = useState<DictionaryTag[] | null>(null);
  const [limits, setLimits] = useState<GroupLimit[]>([]);
  const [group, setGroup] = useState<TagGroup>("CUISINE");
  const [isAdding, setIsAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState<DictionaryTag | null>(null);

  const load = useCallback(async () => {
    try {
      const dictionary = await apiRequest<Dictionary>(API, {}, "태그를 불러오지 못했어요.");
      setTags(dictionary.tags);
      setLimits(dictionary.groups);
    } catch (failure) {
      setError(errorText(failure, "태그를 불러오지 못했어요."));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  /** 바꾼 뒤 사전을 다시 읽습니다. 실패하면 오류를 보이고 false를 돌려줍니다. */
  const run = async (request: () => Promise<unknown>, fallback: string): Promise<boolean> => {
    setError(null);
    try {
      await request();
      await load();
      return true;
    } catch (failure) {
      setError(errorText(failure, fallback));
      return false;
    }
  };

  const rows = (tags ?? []).filter((tag) => tag.tagGroup === group);
  const isVisit = group === "VISIT";

  /** 끌어 놓은 자리로 순서를 바꿉니다. 화면을 먼저 바꾸고, 저장에 실패하면 다시 읽습니다. */
  const dropOn = (targetId: number) => {
    if (draggingId === null || draggingId === targetId || !tags) return;
    const order = rows.map((tag) => tag.tagId);
    const from = order.indexOf(draggingId);
    const to = order.indexOf(targetId);
    order.splice(to, 0, ...order.splice(from, 1));
    const byId = new Map(tags.map((tag) => [tag.tagId, tag]));
    setTags([...tags.filter((tag) => tag.tagGroup !== group), ...order.map((id) => byId.get(id)!)]);
    setDraggingId(null);
    void run(
      () => apiRequest(`${API}/order`, { method: "PUT", body: JSON.stringify({ tagGroup: group, tagIds: order }) }),
      "순서를 바꾸지 못했어요.",
    );
  };

  return (
    <>
      <h1>태그 관리</h1>
      <p className="sub">
        {isVisit
          ? "매장 이용 태그는 기록할 때 고르고, 쓰는 곳에 따라 발견 필터(찾을 때) · 피하고 싶은 조건(피할 때)에도 보여요. 하나만 고르기 짝을 정하면 기록 하나에 둘 중 하나만 골라요(예: 주차 편리 · 주차 어려움)."
          : "태그 사전 전체예요. 직접 더하거나, 이름 · 분류 · 순서를 바꿀 수 있어요. 이미 쓰는 태그는 지우지 않고 숨겨요(새로 고를 수만 없고, 붙어 있던 건 그대로)."}
      </p>
      <div className="bar">
        {TAG_GROUPS.map((item) => (
          <button
            key={item.value}
            className={`chip${group === item.value ? " on" : ""}`}
            type="button"
            onClick={() => {
              setGroup(item.value);
              setIsAdding(false);
            }}
          >
            {item.label} {tags ? NUMBER.format(tags.filter((tag) => tag.tagGroup === item.value).length) : ""}
          </button>
        ))}
        <span className="sp"></span>
        <button className="btn pri" type="button" disabled={isAdding} onClick={() => setIsAdding(true)}>
          + 태그 추가
        </button>
      </div>
      {limits.length > 0 && (
        <LimitBar
          key={group}
          limit={limits.find((item) => item.tagGroup === group)!}
          isVisit={isVisit}
          onSave={(profileMax, recordMax) =>
            run(
              () =>
                apiRequest(`/api/v1/matdagong/taste-tag-groups/${group}`, {
                  method: "PUT",
                  body: JSON.stringify({ profileMax, recordMax }),
                }),
              "고를 수 있는 수를 바꾸지 못했어요.",
            )
          }
        />
      )}
      {error && <p className="a-error">{error}</p>}
      {!tags ? (
        !error && <Loading />
      ) : (
        <div className="tbl open">
          <div className="tr th">
            <span className="hd"></span>
            <span className="c-tg">태그</span>
            <span className="c-use">맛객 프로필</span>
            <span className="c-use">기록</span>
            {isVisit ? (
              <>
                <span className="c-mv">쓰는 곳</span>
                <span className="c-mv">하나만 고르기 짝</span>
              </>
            ) : (
              <span className="c-mv">분류</span>
            )}
            <span className="c-ac"></span>
          </div>
          {isAdding && (
            <AddRow
              group={group}
              onCancel={() => setIsAdding(false)}
              onSave={async (name, tagGroup) => {
                const saved = await run(
                  () => apiRequest(API, { method: "POST", body: JSON.stringify({ name, tagGroup }) }),
                  "태그를 더하지 못했어요.",
                );
                if (saved) {
                  setIsAdding(false);
                  setGroup(tagGroup);
                }
              }}
            />
          )}
          {rows.length === 0 && !isAdding && <p className="a-empty">이 분류에는 태그가 없어요.</p>}
          {rows.map((tag) => (
            <TagRow
              key={tag.tagId}
              tag={tag}
              partners={rows.filter((other) => other.tagId !== tag.tagId)}
              isDragging={draggingId === tag.tagId}
              onDragStart={() => setDraggingId(tag.tagId)}
              onDragEnd={() => setDraggingId(null)}
              onDrop={() => dropOn(tag.tagId)}
              onChange={(body, fallback) =>
                run(() => apiRequest(`${API}/${tag.tagId}`, { method: "PATCH", body: JSON.stringify(body) }), fallback)
              }
              onPartner={(partnerTagId) =>
                run(
                  () =>
                    apiRequest(`${API}/${tag.tagId}/pick-one`, {
                      method: "PUT",
                      body: JSON.stringify({ partnerTagId }),
                    }),
                  "하나만 고르기 짝을 바꾸지 못했어요.",
                )
              }
              onDelete={() => setDeleting(tag)}
            />
          ))}
        </div>
      )}
      {deleting && (
        <ConfirmSheet
          title={`'${deleting.name}' 태그를 지울까요?`}
          text="아무도 쓰지 않은 태그라 맛객 프로필·기록은 그대로예요. 지우면 되돌릴 수 없어요."
          action="지우기"
          request={() => apiRequest(`${API}/${deleting.tagId}`, { method: "DELETE" }, "태그를 지우지 못했어요.")}
          onClose={() => setDeleting(null)}
          onDone={() => {
            setDeleting(null);
            void load();
          }}
        />
      )}
    </>
  );
}

/** 맨 위에 열리는 새 태그 줄입니다(시안 "감칠맛 폭발" 줄). 매장 이용 탭에서는 매장 이용 태그로만 넣습니다(다른 분류와 오가지 않음). */
function AddRow({
  group,
  onCancel,
  onSave,
}: {
  group: TagGroup;
  onCancel: () => void;
  onSave: (name: string, group: TagGroup) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [tagGroup, setTagGroup] = useState<TagGroup>(group);
  const [isSaving, setIsSaving] = useState(false);
  const save = async () => {
    setIsSaving(true);
    await onSave(name.trim(), tagGroup);
    setIsSaving(false);
  };
  return (
    <div className="tr add">
      <span className="hd">⋮⋮</span>
      <span className="c-tg">
        <input
          className="in2 on"
          value={name}
          maxLength={TAG_NAME_MAX}
          placeholder="새 태그 이름"
          autoFocus
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => event.key === "Enter" && name.trim() && void save()}
        />
      </span>
      <span className="c-use">—</span>
      <span className="c-use">—</span>
      {group === "VISIT" ? (
        <>
          <span className="c-mv">
            <ChoiceSelect
              value="BOTH"
              label="둘 다"
              options={[]}
              note="넣은 뒤 바꿀 수 있어요"
              isDisabled
              onChange={() => {}}
            />
          </span>
          <span className="c-mv">—</span>
        </>
      ) : (
        <span className="c-mv">
          <GroupSelect value={tagGroup} onChange={setTagGroup} />
        </span>
      )}
      <span className="c-ac">
        <button className="btn" type="button" onClick={onCancel}>
          취소
        </button>
        <button className="btn pri" type="button" disabled={!name.trim() || isSaving} onClick={() => void save()}>
          저장
        </button>
      </span>
    </div>
  );
}

/**
 * 태그 한 줄입니다. 이름 바꾸기는 그 자리에서 입력 칸으로 바뀌고, 분류를 고르면 "옮기기"로 확인한 뒤 옮깁니다(시안 "비건 가능"
 * 줄). 아무도 안 쓴 태그는 "숨기기" 대신 "지우기"가 보이고, 되돌릴 수 없어 확인 창을 거칩니다. 매장 이용 태그는 분류 칸 대신 쓰는 곳·하나만 고르기 짝 칸이 있고,
 * 고르면 바로 저장합니다. 짝 칸에는 같은 묶음의 다른 태그(셋 이상이면 첫째와 "외 N")가 보입니다.
 */
function TagRow({
  tag,
  partners,
  isDragging,
  onDragStart,
  onDragEnd,
  onDrop,
  onChange,
  onPartner,
  onDelete,
}: {
  tag: DictionaryTag;
  /** 같은 분류의 다른 태그입니다(매장 이용 태그의 하나만 고르기 짝 후보). */
  partners: DictionaryTag[];
  isDragging: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
  onDrop: () => void;
  onChange: (body: TagChange, fallback: string) => Promise<boolean>;
  onPartner: (partnerTagId: number | null) => Promise<boolean>;
  onDelete: () => void;
}) {
  const [name, setName] = useState<string | null>(null);
  const [moveTo, setMoveTo] = useState<TagGroup | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const isUnused = tag.profiles === 0 && tag.records === 0;
  const isVisit = tag.tagGroup === "VISIT";
  const pair = tag.pickOneKey ? partners.filter((other) => other.pickOneKey === tag.pickOneKey) : [];
  const role = VISIT_ROLES.find((item) => item.value === tag.visitRole);

  const save = async (body: TagChange, fallback: string) => {
    setIsSaving(true);
    const saved = await onChange(body, fallback);
    setIsSaving(false);
    if (saved) {
      setName(null);
      setMoveTo(null);
    }
  };

  return (
    <div
      className={`tr${tag.hidden ? " off" : ""}${isDragging ? " drag" : ""}`}
      draggable={name === null}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragOver={(event) => event.preventDefault()}
      onDrop={onDrop}
    >
      <span className="hd">⋮⋮</span>
      <span className="c-tg">
        {name !== null ? (
          <input
            className="in2 on"
            value={name}
            maxLength={TAG_NAME_MAX}
            autoFocus
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => event.key === "Enter" && void save({ name: name.trim() }, "이름을 바꾸지 못했어요.")}
          />
        ) : (
          <>
            <span className="tg-name" title={tag.name}>
              {tag.name}
            </span>
            {tag.hidden && <span className="hid">숨김</span>}
          </>
        )}
      </span>
      <span className="c-use">{NUMBER.format(tag.profiles)}명</span>
      <span className="c-use">{NUMBER.format(tag.records)}개</span>
      {isVisit ? (
        <>
          <span className="c-mv">
            <ChoiceSelect
              value={tag.visitRole}
              label={role?.label ?? "—"}
              options={VISIT_ROLES}
              note={role?.mark}
              isDisabled={isSaving}
              onChange={(next) => {
                if (next && next !== tag.visitRole) void save({ visitRole: next }, "쓰는 곳을 바꾸지 못했어요.");
              }}
            />
          </span>
          <span className="c-mv">
            <ChoiceSelect<number | null>
              value={pair[0]?.tagId ?? null}
              label={pair.length ? pair[0].name + (pair.length > 1 ? ` 외 ${pair.length - 1}` : "") : "없음"}
              options={[
                { value: null, label: "없음" },
                ...partners.map((other) => ({
                  value: other.tagId,
                  label: other.name,
                  mark: other.pickOneKey ? "짝 있음" : undefined,
                })),
              ]}
              note={pair.length ? "기록에 하나만 골라요" : undefined}
              isDisabled={isSaving}
              onChange={(next) => {
                if (next === (pair[0]?.tagId ?? null)) return;
                setIsSaving(true);
                void onPartner(next).finally(() => setIsSaving(false));
              }}
            />
          </span>
        </>
      ) : (
        <span className="c-mv">
          <GroupSelect
            value={moveTo ?? tag.tagGroup}
            note={moveTo ? `${groupLabel(tag.tagGroup)}에서 옮김` : undefined}
            isDisabled={name !== null}
            onChange={(next) => setMoveTo(next === tag.tagGroup ? null : next)}
          />
        </span>
      )}
      <span className="c-ac">
        {name !== null ? (
          <>
            <button className="btn" type="button" onClick={() => setName(null)}>
              취소
            </button>
            <button
              className="btn pri"
              type="button"
              disabled={!name.trim() || isSaving}
              onClick={() => void save({ name: name.trim() }, "이름을 바꾸지 못했어요.")}
            >
              저장
            </button>
          </>
        ) : moveTo ? (
          <>
            <button className="btn" type="button" onClick={() => setMoveTo(null)}>
              취소
            </button>
            <button
              className="btn pri"
              type="button"
              disabled={isSaving}
              onClick={() => void save({ tagGroup: moveTo }, "분류를 옮기지 못했어요.")}
            >
              옮기기
            </button>
          </>
        ) : tag.hidden ? (
          <button
            className="lnk"
            type="button"
            disabled={isSaving}
            onClick={() => void save({ hidden: false }, "다시 보이게 하지 못했어요.")}
          >
            다시 보이기
          </button>
        ) : (
          <>
            <button className="lnk" type="button" onClick={() => setName(tag.name)}>
              이름 바꾸기
            </button>
            {isUnused ? (
              <button className="lnk red" type="button" disabled={isSaving} onClick={onDelete}>
                지우기
              </button>
            ) : (
              <button
                className="lnk"
                type="button"
                disabled={isSaving}
                onClick={() => void save({ hidden: true }, "숨기지 못했어요.")}
              >
                숨기기
              </button>
            )}
          </>
        )}
      </span>
    </div>
  );
}

/**
 * 이 분류에서 고를 수 있는 수입니다. 프로필(매장 이용은 피하고 싶은 조건)과 기록 한 건을 따로 정합니다. 낮추면 이미 더 많이 고른 맛객은
 * 다음에 고쳐 저장할 때 줄여야 해요(지금 고른 것은 그대로).
 */
function LimitBar({
  limit,
  isVisit,
  onSave,
}: {
  limit: GroupLimit;
  isVisit: boolean;
  onSave: (profileMax: number, recordMax: number) => Promise<boolean>;
}) {
  const [profile, setProfile] = useState(String(limit.profileMax));
  const [record, setRecord] = useState(String(limit.recordMax));
  const [isSaving, setIsSaving] = useState(false);
  const isValid = [profile, record].every((value) => {
    const number = Number(value);
    return Number.isInteger(number) && number >= TAG_LIMIT_MIN && number <= TAG_LIMIT_MAX;
  });
  const isChanged = Number(profile) !== limit.profileMax || Number(record) !== limit.recordMax;

  const save = async () => {
    setIsSaving(true);
    await onSave(Number(profile), Number(record));
    setIsSaving(false);
  };

  return (
    <div className="limit">
      <b>고를 수 있는 수</b>
      <label>
        {isVisit ? "피하고 싶은 조건" : "맛객 프로필"}
        <input
          className="in2"
          type="number"
          min={TAG_LIMIT_MIN}
          max={TAG_LIMIT_MAX}
          value={profile}
          onChange={(event) => setProfile(event.target.value)}
        />
        개
      </label>
      <label>
        기록 한 건
        <input
          className="in2"
          type="number"
          min={TAG_LIMIT_MIN}
          max={TAG_LIMIT_MAX}
          value={record}
          onChange={(event) => setRecord(event.target.value)}
        />
        개
      </label>
      <span className="gray">
        {isValid
          ? "낮추면 이미 더 고른 맛객은 다음에 고칠 때 줄여요."
          : `${TAG_LIMIT_MIN}부터 ${TAG_LIMIT_MAX}까지 정할 수 있어요.`}
      </span>
      <button className="btn" type="button" disabled={!isChanged || !isValid || isSaving} onClick={() => void save()}>
        {isSaving ? "저장하는 중…" : "저장"}
      </button>
    </div>
  );
}
