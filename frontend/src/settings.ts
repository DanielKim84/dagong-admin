import { useEffect, useState } from "react";
import { apiRequest } from "./api";
import { errorText } from "./reportParts";

/**
 * 맛다공 운영 설정입니다(맛다공 AdminSettingController). "운영 설정" 메뉴가 고치고, 맛객 신고·이의 신청 화면은 여기의 신고 기준을
 * 읽어 안내합니다(숫자를 화면에 따로 적지 않음). 설정 열쇠·뜻·범위는 서버 OperationSetting이 기준입니다.
 */
export type SettingKey =
  | "REPORT_REVIEW_REPORTERS"
  | "REPORT_HIDE_REPORTERS"
  | "APPEAL_RETRY_DAYS"
  | "AVOID_MIN_TASTERS"
  | "AVOID_SHARE_DENOMINATOR"
  | "AVOID_SHARE_NUMERATOR"
  | "NOTIFICATION_KEEP_DAYS"
  | "OPERATOR_NAME"
  | "CONTACT_EMAIL"
  | "PRIVACY_OFFICER";

export type SettingRow = {
  key: SettingKey;
  group: "REPORT" | "AVOID" | "NOTIFICATION" | "OPERATOR";
  label: string;
  description: string;
  /** 숫자 설정의 단위(명·일 등). 글자 설정이면 null입니다. */
  unit: string | null;
  number: boolean;
  min: number;
  /** 숫자면 가장 큰 값, 글자면 글자 수입니다. */
  max: number;
  value: string;
};

/** 유료 구독 상품입니다. 기간은 1·3·6·12개월로 정해져 있고, 판매와 가격만 고칩니다. */
export type SubscriptionPlan = { termMonths: number; priceAmt: number; onSale: boolean };

export type SettingsView = { settings: SettingRow[]; plans: SubscriptionPlan[] };

export const SETTINGS_API = "/api/v1/matdagong/settings";

let cached: Promise<SettingsView> | null = null;

/** 운영 설정을 읽습니다. 화면을 오가는 동안은 한 번 받은 값을 쓰고, 고친 뒤에는 forget으로 비웁니다. */
export function loadSettings(): Promise<SettingsView> {
  cached ??= apiRequest<SettingsView>(SETTINGS_API, {}, "운영 설정을 불러오지 못했어요.").catch((failure: unknown) => {
    cached = null;
    throw failure;
  });
  return cached;
}

export function forgetSettings() {
  cached = null;
}

/** 신고 기준입니다(맛다공 ReportThresholds·TasterAppealService가 같은 값을 씀). */
export type ReportRules = {
  /** 서로 다른 사람이 이만큼 신고하면 "맛객 신고" 확인 목록에 올라옵니다. */
  review: number;
  /** 서로 다른 사람이 이만큼 신고하면 앱에서 먼저 자동으로 가립니다. */
  hide: number;
  /** 처리한 이의 신청 뒤 다시 신청할 수 있을 때까지의 날 수입니다. */
  retryDays: number;
};

/** 신고 기준을 읽습니다. 받는 동안은 rules가 null이고, 못 받으면 error에 문구가 들어갑니다. */
export function useReportRules(): { rules: ReportRules | null; error: string | null } {
  const [state, setState] = useState<{ rules: ReportRules | null; error: string | null }>({ rules: null, error: null });
  useEffect(() => {
    let active = true;
    loadSettings()
      .then((view) => {
        const number = (key: SettingKey) => Number(view.settings.find((row) => row.key === key)?.value);
        if (active) {
          setState({
            rules: {
              review: number("REPORT_REVIEW_REPORTERS"),
              hide: number("REPORT_HIDE_REPORTERS"),
              retryDays: number("APPEAL_RETRY_DAYS"),
            },
            error: null,
          });
        }
      })
      .catch((failure: unknown) => {
        if (active) setState({ rules: null, error: errorText(failure, "운영 설정을 불러오지 못했어요.") });
      });
    return () => {
      active = false;
    };
  }, []);
  return state;
}
