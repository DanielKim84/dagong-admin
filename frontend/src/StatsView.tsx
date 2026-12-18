import { useCallback, useEffect, useState } from "react";
import { apiRequest, errorText } from "./api";
import { NUMBER, dateLabel } from "./format";
import { Loading } from "./listParts";
import { DEVICE_LABELS, type DeviceKind } from "./userLabels";

/**
 * "사용자 현황" 메뉴입니다(관리자 시안 2026-12-16). 맛다공 서버(AdminUserController /user-stats)가 센 숫자를 1분마다 다시 읽습니다.
 * "지금 쓰는 사람"·"오늘 쓴 사람"·기기는 맛다공 서버가 남기는 앱 사용 기록(UserActivityRecorder, 2026-12-18부터)으로 셉니다.
 */
type Inactivity = "WITHIN_7" | "WITHIN_30" | "WITHIN_90" | "OVER_90";

type UserStats = {
  total: number;
  joinedToday: number;
  activeNow: number;
  activeToday: number;
  activeYesterdaySameTime: number;
  inactiveOver30Days: number;
  devices: Record<DeviceKind, number>;
  signups: { day: string; count: number }[];
  inactivity: Record<Inactivity, number>;
};

const REFRESH_MS = 60_000;

/** 막대 색은 시안과 같습니다(첫 줄은 기본 코랄 .dev i). 색 값은 styles.css :root 변수입니다. */
const DEVICE_COLORS: Record<DeviceKind, string | undefined> = {
  ANDROID: undefined,
  IOS: "var(--ink)",
  PC: "var(--gray-300)",
};
const INACTIVITY_ROWS: readonly { key: Inactivity; label: string; color?: string }[] = [
  { key: "WITHIN_7", label: "7일 안" },
  { key: "WITHIN_30", label: "8~30일", color: "var(--coral-pale)" },
  { key: "WITHIN_90", label: "31~90일", color: "var(--gray-300)" },
  { key: "OVER_90", label: "90일 넘음", color: "var(--ink)" },
];

export function StatsView() {
  const [stats, setStats] = useState<UserStats | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setStats(await apiRequest<UserStats>("/api/v1/matdagong/user-stats", {}, "숫자를 불러오지 못했어요."));
      setError(null);
    } catch (failure) {
      setError(errorText(failure, "숫자를 불러오지 못했어요."));
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [load]);

  return (
    <>
      <h1>사용자 현황</h1>
      <p className="sub">맛다공 사용자 숫자예요. 오늘 기준이고, 1분마다 새로 세요.</p>
      {error && <p className="a-error">{error}</p>}
      {!stats ? (
        !error && <Loading />
      ) : (
        <>
          <div className="kpis">
            <div className="kpi">
              <span>전체 가입자</span>
              <b>{NUMBER.format(stats.total)}명</b>
              <small>오늘 새로 가입 +{NUMBER.format(stats.joinedToday)}</small>
            </div>
            <div className="kpi">
              <span>지금 쓰는 사람</span>
              <b>{NUMBER.format(stats.activeNow)}명</b>
              <small>최근 5분 안에 앱을 쓴 사람</small>
            </div>
            <div className="kpi">
              <span>오늘 쓴 사람</span>
              <b>{NUMBER.format(stats.activeToday)}명</b>
              <small>{compareText(stats.activeToday - stats.activeYesterdaySameTime)}</small>
            </div>
            <div className="kpi warn">
              <span>30일 넘게 안 쓴 사람</span>
              <b>{NUMBER.format(stats.inactiveOver30Days)}명</b>
              <small>전체의 {percent(stats.inactiveOver30Days, stats.total)}%</small>
            </div>
          </div>
          <div className="row2">
            <div className="box">
              <div className="bt">기기별</div>
              {(Object.keys(DEVICE_LABELS) as DeviceKind[]).map((kind) => (
                <ShareRow
                  key={kind}
                  label={DEVICE_LABELS[kind]}
                  count={stats.devices[kind] ?? 0}
                  total={stats.total}
                  color={DEVICE_COLORS[kind]}
                />
              ))}
              <p className="gray">가입자가 마지막으로 쓴 기기로 나눠요.</p>
            </div>
            <SignupBars signups={stats.signups} />
            <div className="box">
              <div className="bt">안 쓴 지 얼마나 됐나</div>
              {INACTIVITY_ROWS.map((row) => (
                <ShareRow
                  key={row.key}
                  label={row.label}
                  count={stats.inactivity[row.key]}
                  total={stats.total}
                  color={row.color}
                />
              ))}
            </div>
          </div>
        </>
      )}
    </>
  );
}

/** 막대 길이는 전체 가입자 중 몫입니다(시안: 640명/1,240명이면 52%). */
function ShareRow({ label, count, total, color }: { label: string; count: number; total: number; color?: string }) {
  return (
    <div className="dev">
      <span>{label}</span>
      <i style={{ width: `${percent(count, total)}%`, ...(color ? { background: color } : {}) }}></i>
      <b>{NUMBER.format(count)}명</b>
    </div>
  );
}

/** 최근 14일 새 가입입니다. 막대 높이는 가장 많은 날을 100%로 두고, 오늘 막대만 진한 코랄입니다. */
function SignupBars({ signups }: { signups: UserStats["signups"] }) {
  const max = Math.max(1, ...signups.map((day) => day.count));
  return (
    <div className="box">
      <div className="bt">최근 {NUMBER.format(signups.length)}일 새 가입</div>
      <div className="bars">
        {signups.map((day, index) => (
          <i
            key={day.day}
            className={index === signups.length - 1 ? "now" : undefined}
            style={{ height: `${(day.count / max) * 100}%` }}
            title={`${dateLabel(day.day)} · ${NUMBER.format(day.count)}명`}
          ></i>
        ))}
      </div>
      <div className="bl">
        <span>{signups.length > 0 ? dateLabel(signups[0].day) : ""}</span>
        <span>오늘</span>
      </div>
    </div>
  );
}

function compareText(difference: number): string {
  if (difference === 0) return "어제 같은 시각과 같아요";
  return `어제 같은 시각보다 ${difference > 0 ? "+" : "−"}${NUMBER.format(Math.abs(difference))}`;
}

function percent(part: number, whole: number): number {
  return whole === 0 ? 0 : Math.round((part / whole) * 100);
}
