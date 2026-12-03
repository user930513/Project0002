/**
 * 가짜 데이터 타입. 03_design/data-model.md 의 테이블 구조를 따른다.
 * 필드 이름은 테이블 컬럼 이름을 camelCase 로 바꾼 것이다 (예: cd_nm ↔ cdNm, D-018).
 */

/** role_cd 값 */
export type RoleCd = "ADMIN" | "USER";

/**
 * user_mst 테이블.
 * 목업이므로 pwd_hash 대신 평문 비밀번호(pwd)를 메모리에만 둔다.
 */
export interface UserMst {
  userId: number;
  email: string;
  pwd: string;
  userNm: string;
  roleCd: RoleCd;
  regDt: string;
  updDt: string;
}

/** cd_mst 테이블 */
export interface CdMst {
  cd: string;
  cdNm: string;
  sortOrd: number | null;
  useYn: boolean;
  rmk: string;
  regDt: string;
  updDt: string;
}

/** cd_dtl 테이블 */
export interface CdDtl {
  cd: string;
  dtlCd: string;
  dtlCdNm: string;
  sortOrd: number | null;
  useYn: boolean;
  rmk: string;
  regDt: string;
  updDt: string;
}
