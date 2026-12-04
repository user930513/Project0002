/**
 * 롤·그룹·메뉴·화면 권한 규칙과 문구 (screen-design.md SCR-004·SCR-006~008, D-025~D-029).
 * 화면(app/(main)/*)과 서버(lib/server/*)가 같은 규칙과 문구를 쓰도록 한 곳에 둔다. 문구는 승인된 3차 목업과 같다.
 */

/** 최고 레벨 (D-025). 이 레벨 롤의 그룹은 화면 권한과 관계없이 모든 화면을 조회·저장한다 (R-026) */
export const TOP_ROLE_LEVEL = 9;
export const ROLE_LVL_MIN = 1;

/** 회원가입한 사용자가 들어가는 기본 그룹 (R-024). 삭제할 수 없다 */
export const DEFAULT_GRP_CD = "DEFAULT";

/** 그룹 관리 화면 경로. 본인 그룹의 이 화면 저장 권한은 끌 수 없다 (D-028) */
export const GROUP_ADMIN_URL = "/groups";

/** 메뉴 관리 화면 경로. 메뉴를 되살릴 수 있게 메뉴 "미사용" 규칙에서 뺀다 (tech-design.md 3장) */
export const MENU_ADMIN_URL = "/menus";

/**
 * 핵심 화면 경로 (D-029): 그룹 관리·메뉴 관리. 이 두 화면을 잃으면 권한과 메뉴를 되살릴 수 없으므로
 * 소메뉴 삭제·경로 변경·미사용과, 속한 대메뉴의 미사용을 막는다 (SCR-008)
 */
export const CORE_MENU_URLS: readonly string[] = [GROUP_ADMIN_URL, MENU_ADMIN_URL];

/** 권한과 관계없이 모든 사용자가 쓰는 화면 (메뉴가 아님): 첫 화면 이동용 루트, 비밀번호 변경 */
export const NON_MENU_PATHS: readonly string[] = ["/", "/account/password"];

/** menu_dtl.menu_url varchar(200) */
export const URL_MAX_LENGTH = 200;

// ---------- 사용자 관리 (SCR-004) ----------
export const SELF_DELETE_BLOCKED = "본인 계정은 삭제할 수 없습니다.";
export const SELF_GRP_CHANGE_BLOCKED = "본인 그룹은 바꿀 수 없습니다.";
export const GRP_REQUIRED = "그룹은 필수입니다.";

// ---------- 그룹 관리 (SCR-006) ----------
export const GRP_IS_MINE = "본인이 속한 그룹은 삭제할 수 없습니다.";
export const GRP_IS_DEFAULT = "기본 그룹(DEFAULT)은 삭제할 수 없습니다.";
export const GRP_HAS_USERS = "소속 사용자가 있는 그룹은 삭제할 수 없습니다.";
export const SELF_GRP_ROLE_CHANGE = "본인 그룹의 롤은 바꿀 수 없습니다.";
export const SELF_GRP_UNUSED = "본인 그룹은 미사용으로 바꿀 수 없습니다.";
export const SELF_GRP_ADMIN_SAVE = "본인 그룹의 그룹 관리 저장 권한은 끌 수 없습니다.";
export const ROLE_REQUIRED = "롤은 필수입니다.";
export const SAVE_GROUP_FIRST = "그룹을 먼저 저장하세요.";
export const TOP_LEVEL_LOCKED = "최고 레벨 롤이라 모든 화면을 쓸 수 있습니다.";
/** 최고 레벨 롤 그룹의 화면 권한 저장을 서버가 거절할 때 (D-031). 화면은 [저장]을 숨기므로 API 를 직접 부를 때 나온다 */
export const TOP_LEVEL_SAVE_REJECTED = "최고 레벨 롤의 그룹은 화면 권한을 저장할 수 없습니다.";
export const SAVE_NEEDS_READ = "저장 권한은 조회 권한이 있을 때만 줄 수 있습니다.";

// ---------- 롤 관리 (SCR-007) ----------
export const ROLE_IS_MINE = "본인 그룹의 롤은 삭제할 수 없습니다.";
export const ROLE_IN_USE = "그룹이 쓰고 있는 롤은 삭제할 수 없습니다.";
export const SELF_ROLE_LVL_CHANGE = "본인 그룹의 롤은 레벨을 바꿀 수 없습니다.";
export const SELF_ROLE_UNUSED = "본인 그룹의 롤은 미사용으로 바꿀 수 없습니다.";
export const ROLE_LVL_INVALID = `레벨은 ${ROLE_LVL_MIN}~${TOP_ROLE_LEVEL}의 정수로 입력해야 합니다.`;

// ---------- 메뉴 관리 (SCR-008) ----------
export const MENU_HAS_DTL = "소메뉴가 남아 있는 대메뉴는 삭제할 수 없습니다. 소메뉴를 먼저 삭제하세요.";
export const CORE_DTL_DELETE = "그룹 관리·메뉴 관리 소메뉴는 삭제할 수 없습니다.";
export const CORE_DTL_URL = "그룹 관리·메뉴 관리 소메뉴는 경로를 바꿀 수 없습니다.";
export const CORE_DTL_UNUSED = "그룹 관리·메뉴 관리 소메뉴는 미사용으로 바꿀 수 없습니다.";
export const CORE_MST_UNUSED = "그룹 관리·메뉴 관리 소메뉴가 속한 대메뉴는 미사용으로 바꿀 수 없습니다.";

/** 레벨 검증. 1~9 의 정수가 아니면 문구, 맞으면 null */
export function roleLvlIssue(lvl: unknown): string | null {
  if (lvl === null || lvl === undefined || lvl === "") return ROLE_LVL_INVALID;
  const n = Number(lvl);
  if (!Number.isInteger(n) || n < ROLE_LVL_MIN || n > TOP_ROLE_LEVEL) return ROLE_LVL_INVALID;
  return null;
}

/**
 * 경로(URL) 검증 (중복 제외). 오류 문구 목록.
 * 필수, "/" 로 시작, 최대 200자 (SCR-008)
 */
export function menuUrlIssues(url: string): string[] {
  if (!url) return ["경로(URL)는 필수입니다."];
  const issues: string[] = [];
  if (!url.startsWith("/")) issues.push('경로(URL)는 "/"로 시작해야 합니다.');
  if (url.length > URL_MAX_LENGTH) issues.push(`경로(URL)는 최대 ${URL_MAX_LENGTH}자입니다.`);
  return issues;
}

export function menuUrlDuplicated(url: string): string {
  return `경로(URL) "${url}"가 중복됩니다.`;
}
