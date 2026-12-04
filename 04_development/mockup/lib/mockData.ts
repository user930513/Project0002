import type {
  CdDtl,
  CdMst,
  MenuDtl,
  MenuMst,
  MenuUserRole,
  RoleMst,
  UserGrp,
  UserMst,
} from "./types";

const T1 = "2026-11-20T09:00:00+09:00";
const T2 = "2026-11-25T14:30:00+09:00";

/** 관리자 홍길동 */
export const ADMIN_USER_ID = 1;

/** 목업 확인용: 지금보다 months 개월 전 시각 (비밀번호 변경 주기 안내 확인용, T-010) */
function monthsAgo(months: number): string {
  const d = new Date();
  d.setMonth(d.getMonth() - months);
  return d.toISOString();
}

function user(
  userId: number,
  loginId: string,
  email: string | null,
  pwd: string,
  userNm: string,
  grpCd: string,
  opts: Partial<Pick<UserMst, "updDt" | "loginFailCnt" | "lockYn" | "pwdChgDt">> = {},
): UserMst {
  return {
    userId,
    loginId,
    email,
    loginFailCnt: 0,
    lockYn: false,
    pwdChgDt: T1,
    pwd,
    userNm,
    grpCd,
    regDt: T1,
    updDt: T1,
    ...opts,
  };
}

/** 회원가입한 사용자가 들어가는 기본 그룹 (R-024) */
export const DEFAULT_GRP_CD = "DEFAULT";

/**
 * user_mst 가짜 데이터: 관리자 1명 + 일반 사용자 3명.
 * 홍길동은 ADMIN_GRP, 일반 사용자는 DEFAULT. park 은 목업 확인용 VIEWER 그룹 (T-006)
 * 아이디는 아이디 규칙(4~20자)에 맞게 kim01·lee01·park01 (D-034)
 * 목업 확인용 상태 (T-010): lee 는 잠긴 상태(실패 5회), kim 은 비밀번호 변경일이 13개월 전(변경 안내 확인용)
 */
export const initialUsers: UserMst[] = [
  user(ADMIN_USER_ID, "admin", "admin@example.com", "admin1234", "홍길동", "ADMIN_GRP"),
  user(2, "kim01", "kim@example.com", "user1234", "김철수", DEFAULT_GRP_CD, {
    pwdChgDt: monthsAgo(13),
  }),
  user(3, "lee01", "lee@example.com", "user1234", "이영희", DEFAULT_GRP_CD, {
    updDt: T2,
    loginFailCnt: 5,
    lockYn: true,
  }),
  user(4, "park01", "park@example.com", "user1234", "박민수", "VIEWER"),
];

// ---------- 권한 기초 데이터 (data-model.md "권한 기초 데이터", D-026) ----------

/** role_mst: ADMIN 관리자(레벨 9), USER 일반(레벨 1) */
export const initialRoles: RoleMst[] = [
  {
    roleCd: "ADMIN",
    roleNm: "관리자",
    roleLvl: 9,
    sortOrd: 1,
    useYn: true,
    rmk: "",
    regDt: T1,
    updDt: T1,
  },
  {
    roleCd: "USER",
    roleNm: "일반",
    roleLvl: 1,
    sortOrd: 2,
    useYn: true,
    rmk: "",
    regDt: T1,
    updDt: T1,
  },
];

/**
 * user_grp: ADMIN_GRP 관리자 그룹(롤 ADMIN), DEFAULT 기본 그룹(롤 USER).
 * VIEWER 조회 그룹은 권한 차이를 목업에서 보기 위한 것이며 DB 기초 데이터에는 넣지 않는다 (T-006).
 */
export const initialGroups: UserGrp[] = [
  {
    grpCd: "ADMIN_GRP",
    grpNm: "관리자 그룹",
    roleCd: "ADMIN",
    sortOrd: 1,
    useYn: true,
    rmk: "",
    regDt: T1,
    updDt: T1,
  },
  {
    grpCd: DEFAULT_GRP_CD,
    grpNm: "기본 그룹",
    roleCd: "USER",
    sortOrd: 2,
    useYn: true,
    rmk: "",
    regDt: T1,
    updDt: T1,
  },
  {
    grpCd: "VIEWER",
    grpNm: "조회 그룹",
    roleCd: "USER",
    sortOrd: 3,
    useYn: true,
    rmk: "목업 확인용",
    regDt: T1,
    updDt: T1,
  },
];

/** menu_mst: SYS 시스템 관리(정렬 1), BASE 기준정보(정렬 2) */
export const initialMenuMst: MenuMst[] = [
  { menuCd: "SYS", menuNm: "시스템 관리", sortOrd: 1, useYn: true, regDt: T1, updDt: T1 },
  { menuCd: "BASE", menuNm: "기준정보", sortOrd: 2, useYn: true, regDt: T1, updDt: T1 },
];

function menuDtl(
  menuCd: string,
  menuDtlCd: string,
  menuDtlNm: string,
  menuUrl: string,
  sortOrd: number,
): MenuDtl {
  return { menuCd, menuDtlCd, menuDtlNm, menuUrl, sortOrd, useYn: true, regDt: T1, updDt: T1 };
}

/** menu_dtl: 소메뉴 5개 */
export const initialMenuDtl: MenuDtl[] = [
  menuDtl("SYS", "USER", "사용자 관리", "/users", 1),
  menuDtl("SYS", "GRP", "그룹 관리", "/groups", 2),
  menuDtl("SYS", "ROLE", "롤 관리", "/roles", 3),
  menuDtl("SYS", "MENU", "메뉴 관리", "/menus", 4),
  menuDtl("BASE", "CODE", "코드 관리", "/codes", 1),
];

function perm(
  grpCd: string,
  menuCd: string,
  menuDtlCd: string,
  readYn: boolean,
  saveYn: boolean,
): MenuUserRole {
  return { grpCd, menuCd, menuDtlCd, readYn, saveYn, regDt: T1, updDt: T1 };
}

/**
 * menu_user_role: DEFAULT 는 코드 관리 조회·저장 (D-026).
 * VIEWER 는 사용자 관리·코드 관리 조회만 (T-006 목업 확인용).
 * ADMIN_GRP 는 최고 레벨 롤이라 행이 없어도 모든 화면을 쓴다 (R-026).
 */
export const initialMenuUserRole: MenuUserRole[] = [
  perm(DEFAULT_GRP_CD, "BASE", "CODE", true, true),
  perm("VIEWER", "SYS", "USER", true, false),
  perm("VIEWER", "BASE", "CODE", true, false),
];

function mst(cd: string, cdNm: string, sortOrd: number, useYn = true, rmk = ""): CdMst {
  return { cd, cdNm, sortOrd, useYn, rmk, regDt: T1, updDt: T1 };
}

/** 시스템 설정 코드 (data-model.md "시스템 설정 코드", D-032) */
export const SYS_CONFIG_CD = "SYS_CONFIG";

/**
 * cd_mst 5건: D-020 의 기존 코드그룹 4건(정렬순서 1~4) + 시스템 설정 SYS_CONFIG(정렬 5, D-032)
 */
export const initialCdMst: CdMst[] = [
  mst("USER_STATUS", "사용자 상태", 1),
  mst("ORDER_STATUS", "주문 상태", 2),
  mst("PAY_METHOD", "결제 수단", 3),
  mst("REGION", "지역", 4, true, "광역 단위"),
  mst(SYS_CONFIG_CD, "시스템 설정", 5),
];

function dtl(
  cd: string,
  dtlCd: string,
  dtlCdNm: string,
  sortOrd: number,
  useYn = true,
  rmk = "",
  cdVal = "",
): CdDtl {
  return { cd, dtlCd, dtlCdNm, cdVal, sortOrd, useYn, rmk, regDt: T1, updDt: T1 };
}

/** cd_dtl 20건: D-020 의 기존 상세코드 18건 + 시스템 설정 2건(D-032) */
export const initialCdDtl: CdDtl[] = [
  dtl("USER_STATUS", "ACTIVE", "활성", 1),
  dtl("USER_STATUS", "LOCKED", "잠김", 2),
  dtl("USER_STATUS", "WITHDRAWN", "탈퇴", 3),

  dtl("ORDER_STATUS", "ORDERED", "주문접수", 1),
  dtl("ORDER_STATUS", "PAID", "결제완료", 2),
  dtl("ORDER_STATUS", "SHIPPING", "배송중", 3),
  dtl("ORDER_STATUS", "DELIVERED", "배송완료", 4),
  dtl("ORDER_STATUS", "CANCELED", "취소", 5),

  dtl("PAY_METHOD", "CARD", "신용카드", 1),
  dtl("PAY_METHOD", "BANK", "계좌이체", 2),
  dtl("PAY_METHOD", "VBANK", "가상계좌", 3),
  dtl("PAY_METHOD", "POINT", "포인트", 4, false, "추후 도입 예정"),

  dtl("REGION", "SEOUL", "서울", 1),
  dtl("REGION", "BUSAN", "부산", 2),
  dtl("REGION", "DAEGU", "대구", 3),
  dtl("REGION", "INCHEON", "인천", 4),
  dtl("REGION", "GWANGJU", "광주", 5),
  dtl("REGION", "DAEJEON", "대전", 6),

  dtl(SYS_CONFIG_CD, "LOGIN_FAIL_LIMIT", "로그인 실패 허용 횟수", 1, true, "", "5"),
  dtl(SYS_CONFIG_CD, "PWD_CHG_CYCLE", "비밀번호 변경 주기(개월)", 2, true, "", "12"),
];
