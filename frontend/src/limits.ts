/**
 * 관리자 화면 입력 칸의 글자 수·숫자 한도입니다. 서버가 같은 한도로 다시 확인하므로, 서버 값을 바꾸면 여기 한 곳만 맞춥니다(화면
 * 파일마다 숫자를 따로 적지 않음). 괄호 안이 기준인 서버 코드입니다.
 */

/** 태그 이름(맛다공 shared/app-rules.json tag.nameMax · TasteTagDictionary, 앱 태그 제안과 같음). */
export const TAG_NAME_MAX = 30;

/** 분류마다 고를 수 있는 수의 범위(맛다공 TagGroupLimits · DB ck_taste_tag_groups_profile_max·record_max). */
export const TAG_LIMIT_MIN = 1;
export const TAG_LIMIT_MAX = 30;

/** 태그 요청 거절 안내(맛다공 AdminTagController.TagRequestDecision). */
export const TAG_REJECT_NOTE_MAX = 300;

/** 이의 신청 답변(맛다공 AdminTasterReportController.AppealDecisionRequest · DB taster_appeals.reply). */
export const APPEAL_REPLY_MAX = 500;

/** 사진 가리기 메모(맛다공 AdminPhotoController.BlockRequest). */
export const PHOTO_BLOCK_MEMO_MAX = 300;

/** 계정 막는 이유(dagong-auth AdminAccountService.MAX_REASON_LENGTH · 맛다공 AdminUserController.BlockRequest). */
export const BLOCK_REASON_MAX = 500;

/** 가게 제보 "고친 내용 반영"의 가게 이름·주소·전화번호(맛다공 AdminPlaceReportController.PlaceDecision · DB restaurant_places 칼럼). */
export const PLACE_NAME_MAX = 120;
export const PLACE_ADDRESS_MAX = 300;
export const PLACE_PHONE_MAX = 40;

/** 약관 문서 이름·한 줄 안내(맛다공 PolicyModels). */
export const POLICY_TITLE_MAX = 40;
export const POLICY_SUMMARY_MAX = 200;
