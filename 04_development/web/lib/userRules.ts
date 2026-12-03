/**
 * 사용자 관리(SCR-004) 행 검증 규칙. 화면(app/(main)/users)과 서버(lib/server/userSave.ts)가 같은 규칙과 문구를 쓴다.
 * 문구는 승인된 2차 목업과 같다.
 */

/** user_mst.user_nm varchar(100) */
export const USER_NM_MAX_LENGTH = 100;

/** 이름 검증. 오류 문구, 없으면 null */
export function userNmIssue(userNm: unknown): string | null {
  const nm = typeof userNm === "string" ? userNm.trim() : "";
  if (!nm) return "이름은 필수입니다.";
  if (nm.length > USER_NM_MAX_LENGTH) return `이름은 최대 ${USER_NM_MAX_LENGTH}자입니다.`;
  return null;
}
