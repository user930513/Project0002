/**
 * 코드성 행(코드 cd_mst, 상세코드 cd_dtl) 검증 규칙.
 * 화면(lib/editableGrid.ts)과 서버(lib/server/codeSave.ts)가 같은 규칙과 문구를 쓰도록 한 곳에 둔다.
 * 규칙: 03_design/screen-design.md SCR-005, 6장 7번(정수 칸). 문구는 승인된 목업과 같다.
 */

export const KEY_MAX_LENGTH = 50;
export const NAME_MAX_LENGTH = 100;
export const REMARK_MAX_LENGTH = 500;
/** 정렬순서: 0 이상, 최대 9자리 정수 (R-030, D-033). 문구는 승인된 4차 목업과 같다 */
export const SORT_ORDER_MIN = 0;
export const SORT_ORDER_MAX = 999_999_999;
export const SORT_ORDER_MESSAGE = "정렬순서는 0 이상의 정수(최대 9자리)로 입력해야 합니다.";

/** 정렬순서 검사. 숫자가 아니거나 정수가 아니거나 범위 밖이면 false */
export function isValidSortOrder(v: unknown): boolean {
  if (v === null || v === undefined || v === "") return false;
  const n = Number(v);
  return Number.isInteger(n) && n >= SORT_ORDER_MIN && n <= SORT_ORDER_MAX;
}

/** cd_dtl.cd_val varchar(100): 코드값 (선택, D-032) */
export const CD_VAL_MAX_LENGTH = 100;
export const CD_VAL_TOO_LONG = `코드값은 최대 ${CD_VAL_MAX_LENGTH}자입니다.`;

export const CD_HAS_DTL = "상세코드가 남아 있는 코드는 삭제할 수 없습니다. 상세코드를 먼저 삭제하세요.";

export interface CodeRuleLabels {
  keyLabel: string;
  nameLabel: string;
  hasSortOrder: boolean;
}

export interface CodeFields {
  /** 앞뒤 공백을 뗀 키 */
  key: string;
  name: unknown;
  sortOrd?: unknown;
  rmk?: unknown;
}

function isBlank(v: unknown): boolean {
  return v === null || v === undefined || String(v).trim() === "";
}

/**
 * 한 행의 값 검증. 오류 문구를 돌려준다(없으면 빈 배열).
 * @param duplicated 키가 중복인지 (중복 판단은 호출하는 쪽에서 한다)
 */
export function codeFieldIssues(row: CodeFields, cfg: CodeRuleLabels, duplicated: boolean): string[] {
  const issues: string[] = [];
  const { key, name } = row;

  if (isBlank(key)) {
    issues.push(`${cfg.keyLabel}는 필수입니다.`);
  } else {
    if (key.length > KEY_MAX_LENGTH) issues.push(`${cfg.keyLabel}는 최대 ${KEY_MAX_LENGTH}자입니다.`);
    if (duplicated) issues.push(`${cfg.keyLabel} "${key}"가 중복됩니다.`);
  }

  if (isBlank(name)) {
    issues.push(`${cfg.nameLabel}은 필수입니다.`);
  } else if (String(name).length > NAME_MAX_LENGTH) {
    issues.push(`${cfg.nameLabel}은 최대 ${NAME_MAX_LENGTH}자입니다.`);
  }

  if (cfg.hasSortOrder && !isValidSortOrder(row.sortOrd)) issues.push(SORT_ORDER_MESSAGE);

  if (typeof row.rmk === "string" && row.rmk.length > REMARK_MAX_LENGTH) {
    issues.push(`비고는 최대 ${REMARK_MAX_LENGTH}자입니다.`);
  }
  return issues;
}

/** 저장 API 요청·응답에서 오류 행을 가리키는 값 */
export type SaveSection = "created" | "updated" | "deleted";

export interface SaveRowError {
  section: SaveSection;
  /** 해당 section 배열 안의 순번 (0부터) */
  index: number;
  key: string;
  message: string;
}
