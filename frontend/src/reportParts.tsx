import { NUMBER, dayTimeLabel } from "./format";

/**
 * 확인 메뉴(맛객 신고·이의 신청·가게 제보)가 같이 쓰는 신고 자료형과 부품입니다. 신고 자료형은 맛다공
 * AdminTasterReportController입니다. 목록 읽기·"더 보기"는 listParts에 있습니다.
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

/** 맛객 신고·이의 신청의 칩입니다. 태그 요청·가게 제보는 처리한 칩이 둘이라 따로 둡니다. */
export type ListStatus = "OPEN" | "DONE";

/**
 * "신고 5명 · 광고 4, 기타 1"의 뒷부분입니다. 맛객 신고와 가게 제보가 같은 규칙을 씁니다: 이유마다 "이름 수"를 쓰고, 이유가 한
 * 가지뿐이면 앞의 "신고 N명"과 겹치므로 이름만 씁니다(시안 "불법·음란 사진", "폐업").
 */
export function reasonSummary<R extends string>(
  reasons: readonly { reason: R; count: number }[],
  labels: Record<R, string>,
): string {
  if (reasons.length === 1) return labels[reasons[0].reason];
  return reasons.map((item) => `${labels[item.reason]} ${NUMBER.format(item.count)}`).join(", ");
}

/** 신고한 사람 수입니다. 가림 기준(운영 설정의 자동 가림 인원)과 같은 셈입니다. */
export function reporterCount(reports: ReportItem[]): number {
  return new Set(reports.map((report) => report.reporterNo)).size;
}

/** 프로필 사진입니다. 사진이 없는 맛객은 앱의 기본 캐릭터 대신 다공 심벌을 보여 줍니다. */
export function Avatar({ url }: { url: string | null }) {
  return <img className="av" src={url ?? "/assets/brand/brand-symbol.png"} alt="" />;
}

/**
 * 받은 신고·제보 한 줄의 글입니다: 설명, 그 아래 "어디·누가 · 받은 때 · 덧붙임". 받은 때는 모든 확인 메뉴가 같은 표기
 * (dayTimeLabel, "오늘 10:12")를 씁니다. 맛객 신고는 신고한 사람을 보여 주지 않아 source에 가게를 넣습니다.
 */
export function ReceivedMemo({
  memo,
  source,
  receivedAt,
  note,
}: {
  memo: string | null;
  source: string;
  receivedAt: string;
  note?: string;
}) {
  return (
    <div className="memo">
      {memo?.trim() || "설명 없음"}
      <small>
        {source} · {dayTimeLabel(receivedAt)}
        {note && ` · ${note}`}
      </small>
    </div>
  );
}

/** 받은 맛객 신고 한 줄의 글입니다. 신고한 사람은 보여 주지 않고 이유·설명·가게·때만 씁니다. */
export function ReportMemo({ report, note }: { report: ReportItem; note?: string }) {
  const where = report.placeId ? `신고한 가게 · ${report.placeName ?? "지워진 가게"}` : "가게 고르지 않음";
  return <ReceivedMemo memo={report.memo} source={where} receivedAt={report.reportedAt} note={note} />;
}
