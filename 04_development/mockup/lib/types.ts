/**
 * 가짜 데이터 타입. 03_design/data-model.md 의 테이블 구조를 따른다.
 * 필드 이름은 테이블 컬럼 이름을 camelCase 로 바꾼 것이다 (예: cd_nm ↔ cdNm, D-018).
 */

/**
 * user_mst 테이블.
 * 목업이므로 pwd_hash 대신 평문 비밀번호(pwd)를 메모리에만 둔다.
 */
export interface UserMst {
  userId: number;
  /** 로그인 아이디: 영문 소문자로 시작하는 영문 소문자+숫자 4~20자 (R-017, D-032) */
  loginId: string;
  /** 선택 입력. 입력하지 않았으면 null (D-032) */
  email: string | null;
  /** 연속 로그인 실패 횟수 (R-028) */
  loginFailCnt: number;
  /** 계정 잠금 (R-028) */
  lockYn: boolean;
  /** 비밀번호 마지막 변경일시 (R-029) */
  pwdChgDt: string;
  pwd: string;
  userNm: string;
  /** 소속 그룹 (user_grp.grp_cd). 2026-12-03 role_cd 대신 사용 (D-023) */
  grpCd: string;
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
  /** 코드값 (설정값 등, D-032). 입력하지 않았으면 "" */
  cdVal: string;
  sortOrd: number | null;
  useYn: boolean;
  rmk: string;
  regDt: string;
  updDt: string;
}

/** role_mst 테이블 (R-023) */
export interface RoleMst {
  roleCd: string;
  roleNm: string;
  /** 1~9, 9가 최고 레벨 (D-025) */
  roleLvl: number | null;
  sortOrd: number | null;
  useYn: boolean;
  rmk: string;
  regDt: string;
  updDt: string;
}

/** user_grp 테이블 (R-021) */
export interface UserGrp {
  grpCd: string;
  grpNm: string;
  roleCd: string;
  sortOrd: number | null;
  useYn: boolean;
  rmk: string;
  regDt: string;
  updDt: string;
}

/** menu_mst 테이블 (대메뉴, R-025) */
export interface MenuMst {
  menuCd: string;
  menuNm: string;
  sortOrd: number | null;
  useYn: boolean;
  regDt: string;
  updDt: string;
}

/** menu_dtl 테이블 (소메뉴, R-025) */
export interface MenuDtl {
  menuCd: string;
  menuDtlCd: string;
  menuDtlNm: string;
  menuUrl: string;
  sortOrd: number | null;
  useYn: boolean;
  regDt: string;
  updDt: string;
}

/** menu_user_role 테이블 (그룹별 화면 권한, R-021). 행이 없으면 조회·저장 모두 없음 */
export interface MenuUserRole {
  grpCd: string;
  menuCd: string;
  menuDtlCd: string;
  readYn: boolean;
  saveYn: boolean;
  regDt: string;
  updDt: string;
}
