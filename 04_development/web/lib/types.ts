/** 가짜 데이터 타입. 03_design/data-model.md 의 테이블 구조를 따른다. */

export type Role = "ADMIN" | "USER";

/** users 테이블 (목업이므로 password_hash 대신 평문 password 를 메모리에만 둔다) */
export interface User {
  id: number;
  email: string;
  password: string;
  name: string;
  role: Role;
  createdAt: string;
  updatedAt: string;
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
