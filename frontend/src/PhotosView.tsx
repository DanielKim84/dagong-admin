import { useEffect, useState } from "react";
import { apiRequest, errorText } from "./api";
import { NUMBER, subjectParticle, timeAgo, timeAgoAt } from "./format";
import { Loading, MoreBar, usePagedList, type Page } from "./listParts";
import type { Summary } from "./menus";
import { BlockSheet, KIND_LABELS, PHOTOS_API, REASONS, photoPlace, useOriginalImage, type Photo } from "./photoParts";

/**
 * "사진" 메뉴입니다(관리자 시안 2026-12-16). 새 사진은 먼저 올라온 것부터 40장씩 보고, 문제가 있으면 가립니다. 다 본 곳에서
 * "여기까지 다 봤어요"를 누르면 그때까지 불러온 사진이 새 사진에서 빠집니다(관리자 모두 같이 쓰는 표시). 가린 사진은 최근에 가린
 * 것부터 보이고 되돌릴 수 있습니다. 서버는 맛다공 AdminPhotoController입니다.
 */
type PhotoStatus = "NEW" | "BLOCKED";

/** 사진 목록 한 묶음입니다. 칩 수는 다른 목록의 counts 대신 newCount·blockedCount로 옵니다(맛다공 AdminPhotoController). */
type PhotoPage = Page<Photo> & { newCount: number; blockedCount: number };

export function PhotosView({ onCountsChanged }: { onCountsChanged: () => Promise<Summary | null> }) {
  const [status, setStatus] = useState<PhotoStatus>("NEW");
  const list = usePagedList<Photo, PhotoPage>(PHOTOS_API, { status }, (photo) => photo.block?.adminId ?? null);
  const { page, setPage, load } = list;
  const [error, setError] = useState<string | null>(null);
  const [blocking, setBlocking] = useState<Photo | null>(null);

  useEffect(() => {
    void load(null);
  }, [load]);

  const changeStatus = (next: PhotoStatus) => {
    if (next === status) return;
    setPage(null);
    setStatus(next);
  };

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
    setError(null);
    try {
      await apiRequest(`${PHOTOS_API}/seen`, {
        method: "POST",
        body: JSON.stringify({ position: page.lastPosition }),
      });
      void onCountsChanged();
      await load(null);
    } catch (failure) {
      setError(errorText(failure, "표시하지 못했어요."));
    }
  };

  const unblock = async (photo: Photo) => {
    setError(null);
    try {
      await apiRequest(`${PHOTOS_API}/${photo.kind}/${photo.id}/block`, { method: "DELETE" }, "되돌리지 못했어요.");
      removeFromList(photo, -1);
    } catch (failure) {
      setError(errorText(failure, "되돌리지 못했어요."));
    }
  };

  const items = page?.items ?? [];
  const counts = list.lastPage;
  const shownError = error ?? list.error;
  return (
    <>
      <h1>사진</h1>
      <p className="sub">
        먼저 올라온 사진부터 보여요. 문제가 있으면 가리고, 다 본 곳에서 "여기까지 다 봤어요"를 누르면 그 위 사진은 새
        사진에서 빠져요.
      </p>
      <div className="bar">
        <button className={`chip${status === "NEW" ? " on" : ""}`} type="button" onClick={() => changeStatus("NEW")}>
          새 사진 {counts ? NUMBER.format(counts.newCount) : ""}
        </button>
        <button
          className={`chip${status === "BLOCKED" ? " on" : ""}`}
          type="button"
          onClick={() => changeStatus("BLOCKED")}
        >
          가린 사진 {counts ? NUMBER.format(counts.blockedCount) : ""}
        </button>
        <span className="sp"></span>
        <span className="sort">{status === "NEW" ? "오래된 순 ↓" : "최근 가린 순 ↓"}</span>
        {status === "NEW" && (
          <button className="btn" type="button" disabled={items.length === 0} onClick={() => void markSeen()}>
            여기까지 다 봤어요
          </button>
        )}
      </div>
      {shownError && <p className="a-error">{shownError}</p>}
      {!page && list.isLoading && <Loading />}
      {page && items.length === 0 && (
        <p className="a-empty">{status === "NEW" ? "새로 올라온 사진이 없어요." : "가린 사진이 없어요."}</p>
      )}
      <div className="grid">
        {items.map((photo) =>
          photo.block ? (
            <BlockedCard
              key={`${photo.kind}-${photo.id}`}
              photo={photo}
              adminName={list.adminNames[photo.block.adminId] ?? "관리자"}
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
      {page && (
        <MoreBar
          page={page}
          unit="장"
          total={status === "NEW" ? page.newCount : page.blockedCount}
          isLoading={list.isLoading}
          onMore={() => void load(page.lastPosition)}
        />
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
