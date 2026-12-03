import type { CdDtl, CdMst, UserMst } from "./types";

const T1 = "2026-11-20T09:00:00+09:00";
const T2 = "2026-11-25T14:30:00+09:00";

/** 관리자 홍길동. 회원가입한 계정이 아닌 이메일로 로그인하면 이 사용자로 들어간다. */
export const ADMIN_USER_ID = 1;

function user(
  userId: number,
  email: string,
  pwd: string,
  userNm: string,
  roleCd: UserMst["roleCd"],
  updDt = T1,
): UserMst {
  return { userId, email, pwd, userNm, roleCd, regDt: T1, updDt };
}

/** user_mst 가짜 데이터: 관리자 1명 + 일반 사용자 3명 */
export const initialUsers: UserMst[] = [
  user(ADMIN_USER_ID, "admin@example.com", "admin1234", "홍길동", "ADMIN"),
  user(2, "kim@example.com", "user1234", "김철수", "USER"),
  user(3, "lee@example.com", "user1234", "이영희", "USER", T2),
  user(4, "park@example.com", "user1234", "박민수", "USER"),
];

function mst(cd: string, cdNm: string, sortOrd: number, useYn = true, rmk = ""): CdMst {
  return { cd, cdNm, sortOrd, useYn, rmk, regDt: T1, updDt: T1 };
}

/** cd_mst 4건 (D-020: 기존 코드그룹 4건, 정렬순서 1~4) */
export const initialCdMst: CdMst[] = [
  mst("USER_STATUS", "사용자 상태", 1),
  mst("ORDER_STATUS", "주문 상태", 2),
  mst("PAY_METHOD", "결제 수단", 3),
  mst("REGION", "지역", 4, true, "광역 단위"),
];

function dtl(
  cd: string,
  dtlCd: string,
  dtlCdNm: string,
  sortOrd: number,
  useYn = true,
  rmk = "",
): CdDtl {
  return { cd, dtlCd, dtlCdNm, sortOrd, useYn, rmk, regDt: T1, updDt: T1 };
}

/** cd_dtl 18건 (D-020: 기존 상세코드 18건) */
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
];
