/** 화면과 API 가 주고받는 데이터 타입. 03_design/data-model.md 의 테이블 구조를 따른다. */

export type Role = "ADMIN" | "USER";

/** 현재 사용자 (GET /api/auth/me). 비밀번호 해시는 서버 밖으로 내보내지 않는다 */
export interface CurrentUser {
  name: string;
  email: string;
  role: Role;
}

/** common_code 테이블 */
export interface CommonCode {
  code: string;
  codeName: string;
  sortOrder: number | null;
  useYn: boolean;
  remark: string;
  createdAt: string;
  updatedAt: string;
}

/** code_group 테이블 */
export interface CodeGroup {
  groupCode: string;
  groupName: string;
  useYn: boolean;
  remark: string;
  createdAt: string;
  updatedAt: string;
}

/** GET /api/code-groups 응답 행: 그룹 + 저장된 상세코드 수 (상세코드가 있는 그룹 삭제 막기에 사용) */
export interface CodeGroupWithCount extends CodeGroup {
  detailCount: number;
}

/** code_detail 테이블 */
export interface CodeDetail {
  groupCode: string;
  code: string;
  codeName: string;
  sortOrder: number | null;
  useYn: boolean;
  remark: string;
  createdAt: string;
  updatedAt: string;
}

/** 일괄 저장 성공 응답 */
export interface SaveResult<T> {
  message: string;
  counts: { created: number; updated: number; deleted: number };
  /** 신규·수정한 행의 저장 후 값 (수정일시 포함) */
  saved: T[];
}
