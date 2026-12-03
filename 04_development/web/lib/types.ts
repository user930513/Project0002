/**
 * 화면과 API 가 주고받는 데이터 타입. 03_design/data-model.md 의 테이블 구조를 따른다.
 * 필드 이름은 테이블 컬럼 이름을 camelCase 로 바꾼 것이다 (예: cd_nm ↔ cdNm, D-018). 승인된 2차 목업과 같다.
 */

/** role_cd 값 */
export type RoleCd = "ADMIN" | "USER";

/** 현재 사용자 (GET /api/auth/me). 비밀번호 해시는 서버 밖으로 내보내지 않는다 */
export interface CurrentUser {
  userNm: string;
  email: string;
  roleCd: RoleCd;
}

/** user_mst 테이블 (pwd_hash 는 서버 밖으로 내보내지 않는다) */
export interface UserMst {
  userId: number;
  email: string;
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

/** GET /api/codes 응답 행: 코드 + 저장된 상세코드 수 (상세코드가 있는 코드 삭제 막기에 사용) */
export interface CdMstWithCount extends CdMst {
  dtlCount: number;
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

/** 일괄 저장 성공 응답 */
export interface SaveResult<T> {
  message: string;
  counts: { created: number; updated: number; deleted: number };
  /** 신규·수정한 행의 저장 후 값 (수정일시 포함) */
  saved: T[];
}
