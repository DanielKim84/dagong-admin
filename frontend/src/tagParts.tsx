import { useEffect, useRef, useState } from "react";

/** "태그 요청"·"태그 관리"가 같이 쓰는 태그 분류와 분류 고르기 칸입니다. */

/** 태그 분류입니다. 순서·이름은 맛다공 TasteTagGroup(앱 models/tasteTags.ts)과 같습니다. */
export type TagGroup = "CUISINE" | "TASTE" | "CAFE" | "TRAVEL" | "MOOD" | "OCCASION" | "VISIT";

export const TAG_GROUPS: readonly { value: TagGroup; label: string }[] = [
  { value: "CUISINE", label: "음식 종류" },
  { value: "TASTE", label: "맛·특징" },
  { value: "CAFE", label: "카페·디저트" },
  { value: "TRAVEL", label: "여행·나들이" },
  { value: "MOOD", label: "뷰·분위기" },
  { value: "OCCASION", label: "누구와·언제" },
  { value: "VISIT", label: "매장 이용" },
];

export function groupLabel(group: TagGroup): string {
  return TAG_GROUPS.find((item) => item.value === group)?.label ?? group;
}

/**
 * 시안의 분류 고르기 칸입니다. 누르면 아래로 분류 목록이 열리고, marked 분류에는 "신청한 분류"를 붙입니다. 고른 값이 marked와
 * 다르면 코랄색으로 바뀌고 note 자리에 "신청: X → 바꿈"이 보입니다(시안). 매장 이용 태그는 기록에 따로 저장돼 다른 분류와 오가지
 * 않아(맛다공 TasteTagDictionary.move) 목록에 매장 이용은 없습니다.
 */
export function GroupSelect({
  value,
  marked,
  note,
  isDisabled = false,
  onChange,
}: {
  value: TagGroup;
  marked?: TagGroup;
  note?: string;
  isDisabled?: boolean;
  onChange: (group: TagGroup) => void;
}) {
  const isChanged = marked !== undefined && value !== marked;
  return (
    <ChoiceSelect
      value={value}
      label={groupLabel(value)}
      options={TAG_GROUPS.filter((item) => item.value !== "VISIT").map((item) => ({
        ...item,
        mark: item.value === marked ? "신청한 분류" : undefined,
      }))}
      note={isChanged ? `신청: ${groupLabel(marked)} → 바꿈` : note}
      isChanged={isChanged}
      isDisabled={isDisabled}
      onChange={onChange}
    />
  );
}

/**
 * 누르면 아래로 고를 것이 열리는 칸입니다(시안 분류 고르기 모양). 분류 고르기와 매장 이용 태그의 쓰는 곳·하나만 고르기 짝이 같이
 * 씁니다. isChanged면 코랄색, note는 칸 아래 작은 글입니다.
 */
export function ChoiceSelect<T extends string | number | null>({
  value,
  label,
  options,
  note,
  isChanged = false,
  isDisabled = false,
  onChange,
}: {
  value: T;
  label: string;
  options: readonly { value: T; label: string; mark?: string }[];
  note?: string;
  isChanged?: boolean;
  isDisabled?: boolean;
  onChange: (value: T) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!isOpen) return;
    const close = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setIsOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [isOpen]);

  return (
    <div
      ref={ref}
      className={`sel${isChanged ? " changed" : ""}${isOpen ? " open" : ""}${isDisabled ? " off" : ""}`}
      role="button"
      tabIndex={isDisabled ? -1 : 0}
      onClick={() => !isDisabled && setIsOpen((open) => !open)}
    >
      <span className="sel-v" title={label}>
        {label}
      </span>
      {!isDisabled && <b>{isOpen ? "▴" : "▾"}</b>}
      {note && <small title={note}>{note}</small>}
      {isOpen && (
        <span className="menu">
          {options.map((item) => (
            <span
              key={String(item.value)}
              className={item.value === value ? "on" : undefined}
              onClick={(event) => {
                event.stopPropagation();
                setIsOpen(false);
                onChange(item.value);
              }}
            >
              {item.label}
              {item.mark && <i>{item.mark}</i>}
            </span>
          ))}
        </span>
      )}
    </div>
  );
}
