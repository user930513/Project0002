/**
 * 화면과 API 가 주고받는 데이터 타입. 03_design/data-model.md 의 테이블 구조를 따른다.
 * 필드 이름은 테이블 컬럼 이름을 camelCase 로 바꾼 것이다 (예: cd_nm ↔ cdNm, D-018). 승인된 4차 목업과 같다.
 */

/** 현재 사용자 (GET /api/auth/me). 비밀번호 해시는 서버 밖으로 내보내지 않는다 */
export interface CurrentUser {
  userId: number;
  /** 로그인 아이디 (user_mst.login_id) */
  loginId: string;
  userNm: string;
  /** 선택 입력. 없으면 null */
  email: string | null;
  /** 소속 그룹 (user_mst.grp_cd) */
  grpCd: string;
  /** 소속 그룹명. 그룹이 없으면 빈 값 */
  grpNm: string;
  /** 소속 그룹의 롤 (user_grp.role_cd). 그룹이 없으면 빈 값 */
  roleCd: string;
  /** 비밀번호 변경 주기가 지났는지: 마지막 변경일시 + 주기(개월) ≤ 지금 (R-029, tech-design.md 3장) */
  pwdChangeDue: boolean;
  /** 비밀번호 변경 주기(개월). SYS_CONFIG/PWD_CHG_CYCLE, 없거나 잘못되면 12. 안내 문구에 쓴다 */
  pwdChgCycle: number;
}

/** 화면 하나의 권한 */
export interface ScreenPermission {
  read: boolean;
  save: boolean;
}

/** 좌측 메뉴의 소메뉴 (조회 권한이 있는 것만) */
export interface MenuTreeLeaf {
  menuCd: string;
  menuDtlCd: string;
  menuDtlNm: string;
  menuUrl: string;
}

/** 좌측 메뉴의 대메뉴와 그 소메뉴 */
export interface MenuTreeItem {
  menuCd: string;
  menuNm: string;
  items: MenuTreeLeaf[];
}

/**
 * GET /api/auth/menus 응답.
 * - menus: 좌측 메뉴 (screen-design.md 3장). 첫 허용 화면은 menus[0].items[0]
 * - screens: 조회 권한이 있는 화면 경로별 권한 (메뉴에 보이지 않아도 쓸 수 있는 화면 포함. 예: 미사용 상태의 메뉴 관리)
 */
export interface MyMenus {
  menus: MenuTreeItem[];
  screens: Record<string, ScreenPermission>;
}

/** user_mst 테이블 (pwd_hash 는 서버 밖으로 내보내지 않는다) */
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
  userNm: string;
  /** 소속 그룹 (user_grp.grp_cd, D-023) */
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

/** GET /api/codes 응답 행: 코드 + 저장된 상세코드 수 (상세코드가 있는 코드 삭제 막기에 사용) */
export interface CdMstWithCount extends CdMst {
  dtlCount: number;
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

/** GET /api/roles 응답 행: 롤 + 이 롤을 쓰는 그룹 수 (그룹이 쓰는 롤 삭제 막기에 사용) */
export interface RoleMstWithCount extends RoleMst {
  grpCount: number;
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

/** GET /api/groups 응답 행: 그룹 + 소속 사용자 수 (사용자가 있는 그룹 삭제 막기에 사용) */
export interface UserGrpWithCount extends UserGrp {
  userCount: number;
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

/**
 * GET /api/menus 응답 행: 대메뉴 + 저장된 소메뉴 수(소메뉴가 있는 대메뉴 삭제 막기)
 * + 핵심 화면(그룹 관리·메뉴 관리) 소메뉴가 있는지(대메뉴 미사용 막기, D-029)
 */
export interface MenuMstWithCount extends MenuMst {
  dtlCount: number;
  hasCoreDtl: boolean;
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

/**
 * GET /api/groups/{grpCd}/menus 응답 행: 소메뉴 1개와 그 그룹의 조회·저장 권한 (menu_user_role).
 * 권한 행이 없으면 조회·저장 모두 false
 */
export interface GroupMenuPerm {
  menuCd: string;
  menuDtlCd: string;
  menuNm: string;
  menuDtlNm: string;
  menuUrl: string;
  readYn: boolean;
  saveYn: boolean;
}

/** 일괄 저장 성공 응답 */
export interface SaveResult<T> {
  message: string;
  counts: { created: number; updated: number; deleted: number };
  /** 신규·수정한 행의 저장 후 값 (수정일시 포함) */
  saved: T[];
}
