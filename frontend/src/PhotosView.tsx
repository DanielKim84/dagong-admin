import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "./api";
import { NUMBER, subjectParticle, timeAgo, timeAgoAt } from "./format";
import type { Summary } from "./menus";
import { BlockSheet, KIND_LABELS, PHOTOS_API, REASONS, photoPlace, useOriginalImage, type Photo } from "./photoParts";

/**
 * "사진" 메뉴입니다(관리자 시안 2026-12-16). 새 사진은 먼저 올라온 것부터 40장씩 보고, 문제가 있으면 가립니다. 다 본 곳에서
 * "여기까지 다 봤어요"를 누르면 그때까지 불러온 사진이 새 사진에서 빠집니다(관리자 모두 같이 쓰는 표시). 가린 사진은 최근에 가린
 * 것부터 보이고 되돌릴 수 있습니다. 서버는 맛다공 AdminPhotoController입니다.
 */
type PhotoStatus = "NEW" | "BLOCKED";

type PhotoPage = {
  items: Photo[];
  lastPosition: string | null;
  hasMore: boolean;
  newCount: number;
  blockedCount: number;
  /** 한 번에 불러오는 수입니다(서버가 정함). */
  pageSize: number;
};

export function PhotosView({ onCountsChanged }: { onCountsChanged: () => Promise<Summary | null> }) {
  const [status, setStatus] = useState<PhotoStatus>("NEW");
  const [page, setPage] = useState<PhotoPage | null>(null);
  const [adminNames, setAdminNames] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [blocking, setBlocking] = useState<Photo | null>(null);

  /** cursor가 없으면 처음부터 다시 읽고, 있으면 그 뒤 묶음을 지금 목록 아래에 붙입니다. */
  const load = useCallback(async (nextStatus: PhotoStatus, cursor: string | null) => {
    setIsLoading(true);
    setError(null);
    try {
      const query = new URLSearchParams({ status: nextStatus });
      if (cursor) query.set("cursor", cursor);
      const next = await apiRequest<PhotoPage>(`${PHOTOS_API}?${query}`, {}, "사진을 불러오지 못했어요.");
      setPage((previous) => (cursor && previous ? { ...next, items: [...previous.items, ...next.items] } : next));
      const adminIds = [...new Set(next.items.flatMap((photo) => (photo.block ? [photo.block.adminId] : [])))];
      if (adminIds.length > 0) {
        const names = await apiRequest<Record<string, string>>(`/api/v1/accounts/names?ids=${adminIds.join(",")}`);
        setAdminNames((previous) => ({ ...previous, ...names }));
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "사진을 불러오지 못했어요.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(status, null);
  }, [load, status]);

  /**
   * 목록에서 사진 한 장을 빼고 위쪽 칩 수를 맞춥니다. 가린 사진 수는 바로 더하고 빼고, 새 사진 수는 왼쪽 메뉴 수를 다시 읽어
   * 씁니다(되돌린 사진이 "여기까지 다 봤어요" 앞이면 새 사진이 아니어서 화면만으로는 알 수 없음).
   */
  const removeFromList = (photo: Photo, move: -1 | 1) => {
    setPage(
      (previous) =>
        previous && {
          ...previous,
          items: previous.items.filter((item) => item.kind !== photo.kind || item.id !== photo.id),
          newCount: previous.newCount - (move === 1 ? 1 : 0),
          blockedCount: previous.blockedCount + move,
        },
    );
    void onCountsChanged().then((counts) => {
      if (counts?.photos !== undefined) {
        const photos = counts.photos;
        setPage((previous) => previous && { ...previous, newCount: photos });
      }
    });
  };

  const markSeen = async () => {
    if (!page?.lastPosition) return;
    try {
      await apiRequest(`${PHOTOS_API}/seen`, {
        method: "POST",
        body: JSON.stringify({ position: page.lastPosition }),
      });
      void onCountsChanged();
      await load("NEW", null);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "표시하지 못했어요.");
    }
  };

  const unblock = async (photo: Photo) => {
    try {
      await apiRequest(`${PHOTOS_API}/${photo.kind}/${photo.id}/block`, { method: "DELETE" }, "되돌리지 못했어요.");
      removeFromList(photo, -1);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "되돌리지 못했어요.");
    }
  };

  const items = page?.items ?? [];
  const total = status === "NEW" ? page?.newCount : page?.blockedCount;
  return (
    <>
      <h1>사진</h1>
      <p className="sub">
        먼저 올라온 사진부터 보여요. 문제가 있으면 가리고, 다 본 곳에서 "여기까지 다 봤어요"를 누르면 그 위 사진은 새
        사진에서 빠져요.
      </p>
      <div className="bar">
        <button className={`chip${status === "NEW" ? " on" : ""}`} type="button" onClick={() => setStatus("NEW")}>
          새 사진 {page ? NUMBER.format(page.newCount) : ""}
        </button>
        <button
          className={`chip${status === "BLOCKED" ? " on" : ""}`}
          type="button"
          onClick={() => setStatus("BLOCKED")}
        >
          가린 사진 {page ? NUMBER.format(page.blockedCount) : ""}
        </button>
        <span className="sp"></span>
        <span className="sort">{status === "NEW" ? "오래된 순 ↓" : "최근 가린 순 ↓"}</span>
        {status === "NEW" && (
          <button className="btn" type="button" disabled={items.length === 0} onClick={() => void markSeen()}>
            여기까지 다 봤어요
          </button>
        )}
      </div>
      {error && <p className="a-error">{error}</p>}
      {page && items.length === 0 && !isLoading && (
        <p className="a-empty">{status === "NEW" ? "새로 올라온 사진이 없어요." : "가린 사진이 없어요."}</p>
      )}
      <div className="grid">
        {items.map((photo) =>
          photo.block ? (
            <BlockedCard
              key={`${photo.kind}-${photo.id}`}
              photo={photo}
              adminName={adminNames[photo.block.adminId] ?? "관리자"}
              onUnblock={() => void unblock(photo)}
            />
          ) : (
            <div className="card" key={`${photo.kind}-${photo.id}`}>
              {photo.illegalReports > 0 && <span className="flag">불법·음란 신고</span>}
              <img src={photo.url} alt="" loading="lazy" />
              <div className="info">
                <div className="who">{photo.nickname}</div>
                <div className="meta">
                  {photoPlace(photo)} · {timeAgo(photo.uploadedAt)}
                </div>
                <div className="row">
                  <span className="kind">{KIND_LABELS[photo.kind]}</span>
                  <button className="hide" type="button" onClick={() => setBlocking(photo)}>
                    가리기
                  </button>
                </div>
              </div>
            </div>
          ),
        )}
      </div>
      {page && items.length > 0 && total !== undefined && (
        <div className="more">
          {page.hasMore && (
            <button
              className="btn"
              type="button"
              disabled={isLoading}
              onClick={() => void load(status, page.lastPosition)}
            >
              더 보기
            </button>
          )}
          <span>
            {NUMBER.format(total)}장 중 {NUMBER.format(items.length)}장을 봤어요 ·{" "}
            {page ? NUMBER.format(page.pageSize) : ""}장씩 불러와요
          </span>
        </div>
      )}
      {blocking && (
        <BlockSheet
          photo={blocking}
          onClose={() => setBlocking(null)}
          onBlocked={() => {
            removeFromList(blocking, 1);
            setBlocking(null);
          }}
        />
      )}
    </>
  );
}

/** 가린 사진 카드입니다. 원본을 흐리게 보여 줍니다. */
function BlockedCard({ photo, adminName, onUnblock }: { photo: Photo; adminName: string; onUnblock: () => void }) {
  const imageUrl = useOriginalImage(photo);
  const block = photo.block!;
  const reason = REASONS.find((item) => item.value === block.reason)?.short ?? "";
  return (
    <div className="card blocked">
      {imageUrl ? <img src={imageUrl} alt="" /> : <div className="ph-empty" />}
      <div className="veil">가린 사진</div>
      <div className="info">
        <div className="who">{photo.nickname}</div>
        <div className="meta" title={block.memo ?? undefined}>
          {reason} · {adminName}
          {subjectParticle(adminName)} {timeAgoAt(block.blockedAt)} 가림
        </div>
        <div className="row">
          <span className="kind">{KIND_LABELS[photo.kind]}</span>
          <button className="hide" type="button" onClick={onUnblock}>
            되돌리기
          </button>
        </div>
      </div>
    </div>
  );
}
