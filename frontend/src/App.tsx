import { useCallback, useEffect, useState } from "react";
import { apiRequest, isForbidden } from "./api";
import { logout } from "./auth";
import { NUMBER } from "./format";
import { GROUP_LABELS, MENUS, menuFromHash, type Menu, type MenuKey, type Summary } from "./menus";
import { AppealsView } from "./AppealsView";
import { PhotosView } from "./PhotosView";
import { PlaceReportsView } from "./PlaceReportsView";
import { SettingsView } from "./SettingsView";
import { StatsView } from "./StatsView";
import { TagAdminView } from "./TagAdminView";
import { TagRequestsView } from "./TagRequestsView";
import { TasterReportsView } from "./TasterReportsView";
import { UsersView } from "./UsersView";

type AdminService = { code: string; name: string; ready: boolean };
type AdminProfile = { accountId: string; name: string | null };

/** 관리자 화면 틀입니다: 위쪽 서비스 탭·관리자 이름·로그아웃, 왼쪽 메뉴(처리할 것 수), 오른쪽 메뉴 화면. */
export function App() {
  const [profile, setProfile] = useState<AdminProfile | null>(null);
  const [services, setServices] = useState<AdminService[]>([]);
  const [summary, setSummary] = useState<Summary>({});
  const [menu, setMenu] = useState<MenuKey>(() => menuFromHash(window.location.hash));
  const [failure, setFailure] = useState<"forbidden" | string | null>(null);
  // 지금은 맛다공만 열려 있습니다. 여다공을 열면 고른 탭에 따라 메뉴와 요청 경로(/api/v1/<서비스>)를 바꿉니다.
  const service = "matdagong";

  useEffect(() => {
    Promise.all([
      apiRequest<AdminProfile>("/api/v1/me"),
      apiRequest<AdminService[]>("/api/v1/services"),
      apiRequest<Summary>(`/api/v1/${service}/summary`),
    ])
      .then(([me, list, counts]) => {
        setProfile(me);
        setServices(list);
        setSummary(counts);
      })
      .catch((error: unknown) => {
        setFailure(isForbidden(error) ? "forbidden" : error instanceof Error ? error.message : "화면을 열지 못했어요.");
      });
  }, []);

  /** 메뉴 화면에서 처리하면 왼쪽 메뉴의 처리할 것 수를 다시 읽습니다. 읽은 수는 메뉴 화면 칩에도 씁니다(같은 기준). */
  const refreshSummary = useCallback(async (): Promise<Summary | null> => {
    try {
      const counts = await apiRequest<Summary>(`/api/v1/${service}/summary`);
      setSummary(counts);
      return counts;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    const onHashChange = () => setMenu(menuFromHash(window.location.hash));
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  if (failure) {
    return (
      <div className="a-gate">
        <img src="/assets/brand/brand-logo.png" alt="dagong" />
        <p>
          {failure === "forbidden"
            ? "관리자 권한이 없는 계정이에요. 관리자로 등록된 계정으로 다시 로그인해 주세요."
            : failure}
        </p>
        <button className="btn pri" type="button" onClick={() => void logout()}>
          다른 계정으로 로그인
        </button>
      </div>
    );
  }

  const current = MENUS.find((item) => item.key === menu)!;
  return (
    <>
      <header className="top">
        <img className="logo" src="/assets/brand/brand-logo.png" alt="dagong" />
        <span className="admin-tag">관리자</span>
        <div className="tabs">
          {services.map((item) => (
            <div key={item.code} className={`tab${item.code === service ? " on" : ""}${item.ready ? "" : " soon"}`}>
              {item.name}
              {!item.ready && <small>준비 중</small>}
            </div>
          ))}
        </div>
        <div className="me">
          <span>
            <b>{profile?.name ?? "관리자"}</b> 관리자
          </span>
          <button type="button" onClick={() => void logout()}>
            로그아웃
          </button>
        </div>
      </header>
      <div className="wrap">
        <nav>
          {MENUS.map((item, index) => (
            <MenuItem
              key={item.key}
              menu={item}
              groupLabel={
                item.group !== "top" && MENUS[index - 1]?.group !== item.group ? GROUP_LABELS[item.group] : null
              }
              isActive={item.key === menu}
              count={item.countKey ? summary[item.countKey] : undefined}
            />
          ))}
        </nav>
        <main>
          {menu === "photos" ? (
            <PhotosView onCountsChanged={refreshSummary} />
          ) : menu === "reports" ? (
            <TasterReportsView onCountsChanged={refreshSummary} />
          ) : menu === "appeals" ? (
            <AppealsView onCountsChanged={refreshSummary} />
          ) : menu === "tags" ? (
            <TagRequestsView onCountsChanged={refreshSummary} />
          ) : menu === "places" ? (
            <PlaceReportsView onCountsChanged={refreshSummary} />
          ) : menu === "tagadmin" ? (
            <TagAdminView />
          ) : menu === "settings" ? (
            <SettingsView />
          ) : menu === "users" ? (
            <UsersView myAccountId={profile?.accountId ?? null} />
          ) : menu === "stats" ? (
            <StatsView />
          ) : (
            <>
              <h1>{current.label}</h1>
              <p className="sub">준비 중이에요.</p>
            </>
          )}
        </main>
      </div>
    </>
  );
}

function MenuItem({
  menu,
  groupLabel,
  isActive,
  count,
}: {
  menu: Menu;
  groupLabel: string | null;
  isActive: boolean;
  count: number | undefined;
}) {
  const isSoon = menu.isComingSoon === true;
  return (
    <>
      {groupLabel && <div className="grp">{groupLabel}</div>}
      <a className={`item${isActive ? " on" : ""}${isSoon ? " soon" : ""}`} href={isSoon ? undefined : `#${menu.key}`}>
        <span className="ic">{menu.icon}</span>
        {menu.label}
        {isSoon ? (
          <span className="cnt soft">준비 중</span>
        ) : (
          count !== undefined &&
          count > 0 && <span className={`cnt${menu.isSoftCount ? " soft" : ""}`}>{NUMBER.format(count)}</span>
        )}
      </a>
    </>
  );
}
