import { useEffect, useState } from "react";
import { apiImageUrl, apiRequest, errorText } from "./api";
import { NUMBER, timeAgoAt } from "./format";
import { PHOTO_BLOCK_MEMO_MAX } from "./limits";

/**
 * 사진 가리기에 쓰는 자료형과 부품입니다. "사진" 메뉴(PhotosView)와 "맛객 신고" 메뉴(TasterReportsView, 이 맛객의 사진)가 함께
 * 씁니다(reportParts·tagParts와 같은 공용 파일). 서버는 맛다공 AdminPhotoController입니다.
 */
export type PhotoKind = "RECORD" | "MENU" | "AVATAR" | "COVER";
export type BlockReason = "ILLEGAL" | "ADVERTISING" | "COPYRIGHT" | "OTHER";

export type Photo = {
  kind: PhotoKind;
  id: string;
  accountId: string;
  nickname: string;
  placeName: string | null;
  uploadedAt: string;
  url: string;
  illegalReports: number;
  block: { reason: BlockReason; memo: string | null; adminId: string; blockedAt: string } | null;
};

export const PHOTOS_API = "/api/v1/matdagong/photos";

export const KIND_LABELS: Record<PhotoKind, string> = {
  RECORD: "기록 사진",
  MENU: "메뉴 사진",
  AVATAR: "프로필",
  COVER: "배경",
};

/** 사진 종류의 전체 이름입니다. 사용자 관리 처리 내역("프로필 사진 1장 가림")과 카드 둘째 줄이 씁니다. */
export const PHOTO_NAMES: Record<PhotoKind, string> = {
  RECORD: KIND_LABELS.RECORD,
  MENU: KIND_LABELS.MENU,
  AVATAR: "프로필 사진",
  COVER: "배경 사진",
};

/** 카드 둘째 줄의 "어디 사진인지"입니다. 프로필·배경 사진은 가게가 없어 종류를 씁니다. */
export function photoPlace(photo: Photo): string {
  if (photo.kind === "AVATAR" || photo.kind === "COVER") return PHOTO_NAMES[photo.kind];
  return photo.placeName ?? "";
}

/** 가리기 창의 이유입니다. 맛다공 PhotoBlockReason과 같은 값입니다. */
export const REASONS: readonly { value: BlockReason; label: string; short: string }[] = [
  { value: "ILLEGAL", label: "불법·음란", short: "불법·음란" },
  { value: "ADVERTISING", label: "광고·홍보", short: "광고" },
  { value: "COPYRIGHT", label: "남의 사진·저작권", short: "저작권" },
  { value: "OTHER", label: "기타", short: "기타" },
];

/**
 * 가린 사진의 관리자용 원본 주소입니다. 공개 사진 주소는 이제 "가려진 사진"을 주므로 원본을 따로 받아 임시 주소로 씁니다.
 * 맛객 신고 화면의 "이 맛객의 사진"도 씁니다.
 */
export function useOriginalImage(photo: Pick<Photo, "kind" | "id">): string | null {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  useEffect(() => {
    let url: string | null = null;
    let isCurrent = true;
    apiImageUrl(`${PHOTOS_API}/${photo.kind}/${photo.id}/original`)
      .then((created) => {
        url = created;
        if (isCurrent) setImageUrl(created);
        else URL.revokeObjectURL(created);
      })
      .catch(() => undefined);
    return () => {
      isCurrent = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [photo.kind, photo.id]);
  return imageUrl;
}

/** "이 사진을 가릴까요?" 창입니다. 기타 이유는 메모를 꼭 적습니다(서버도 같은 규칙). */
export function BlockSheet({
  photo,
  onClose,
  onBlocked,
}: {
  photo: Photo;
  onClose: () => void;
  onBlocked: () => void;
}) {
  const [reason, setReason] = useState<BlockReason | null>(null);
  const [memo, setMemo] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const needsMemo = reason === "OTHER" && memo.trim() === "";

  const submit = async () => {
    if (!reason || needsMemo) return;
    setIsSaving(true);
    setError(null);
    try {
      await apiRequest(
        `${PHOTOS_API}/${photo.kind}/${photo.id}/block`,
        { method: "POST", body: JSON.stringify({ reason, memo: memo.trim() || null }) },
        "사진을 가리지 못했어요.",
      );
      onBlocked();
    } catch (failure) {
      setError(errorText(failure, "사진을 가리지 못했어요."));
      setIsSaving(false);
    }
  };

  const where =
    photo.kind === "RECORD" || photo.kind === "MENU"
      ? `${photo.placeName} ${KIND_LABELS[photo.kind]}`
      : photoPlace(photo);
  return (
    <div className="sheet">
      <div className="dim" onClick={onClose} />
      <div className="modal">
        <img className="big" src={photo.url} alt="" />
        <div className="body">
          <h2>이 사진을 가릴까요?</h2>
          <p className="mi">
            {photo.nickname} · {where}
            <br />
            {timeAgoAt(photo.uploadedAt)} 올림
            {photo.illegalReports > 0 && ` · 불법·음란 신고 ${NUMBER.format(photo.illegalReports)}건`}
          </p>
          {REASONS.map((item) => (
            <button
              key={item.value}
              className={`opt${reason === item.value ? " on" : ""}`}
              type="button"
              onClick={() => setReason(item.value)}
            >
              <i></i>
              {item.label}
            </button>
          ))}
          <textarea
            value={memo}
            maxLength={PHOTO_BLOCK_MEMO_MAX}
            placeholder={reason === "OTHER" ? "가리는 이유를 적어 주세요" : "메모 (관리자만 봐요)"}
            onChange={(event) => setMemo(event.target.value)}
          />
          <p className="gray">
            가리면 앱에서 이 사진 자리에 "가려진 사진"이 보여요. 처리 기록에 남고 되돌릴 수 있어요.
          </p>
          {error && <p className="a-error">{error}</p>}
          <div className="acts">
            <button className="btn" type="button" onClick={onClose}>
              취소
            </button>
            <button
              className="btn pri"
              type="button"
              disabled={!reason || needsMemo || isSaving}
              onClick={() => void submit()}
            >
              사진 가리기
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
