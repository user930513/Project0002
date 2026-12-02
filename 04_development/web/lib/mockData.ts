import type { CodeDetail, CodeGroup, CommonCode, User } from "./types";

const T1 = "2026-11-20T09:00:00+09:00";
const T2 = "2026-11-25T14:30:00+09:00";

/** 가짜 사용자. 로그인은 형식 검증만 하므로, 로그인하면 항상 첫 번째 사용자로 표시한다. */
export const initialUsers: User[] = [
  {
    id: 1,
    email: "admin@example.com",
    password: "admin1234",
    name: "홍길동",
    role: "ADMIN",
    createdAt: T1,
    updatedAt: T1,
  },
];

function cc(
  code: string,
  codeName: string,
  sortOrder: number,
  useYn: boolean,
  remark = "",
  updatedAt = T1,
): CommonCode {
  return { code, codeName, sortOrder, useYn, remark, createdAt: T1, updatedAt };
}

/** 공통코드 10건 */
export const initialCommonCodes: CommonCode[] = [
  cc("DEPT_HR", "인사팀", 1, true),
  cc("DEPT_FIN", "재무팀", 2, true),
  cc("DEPT_DEV", "개발팀", 3, true, "", T2),
  cc("DEPT_SALES", "영업팀", 4, true),
  cc("DEPT_MKT", "마케팅팀", 5, true),
  cc("DEPT_CS", "고객지원팀", 6, true, "", T2),
  cc("DEPT_PLAN", "기획팀", 7, true),
  cc("DEPT_LEGAL", "법무팀", 8, true),
  cc("DEPT_QA", "품질관리팀", 9, true),
  cc("DEPT_OPS", "운영팀", 10, false, "2026년 조직 개편으로 미사용", T2),
];

function cg(groupCode: string, groupName: string, useYn: boolean, remark = ""): CodeGroup {
  return { groupCode, groupName, useYn, remark, createdAt: T1, updatedAt: T1 };
}

/** 코드그룹 4건 */
export const initialCodeGroups: CodeGroup[] = [
  cg("USER_STATUS", "사용자 상태", true),
  cg("ORDER_STATUS", "주문 상태", true),
  cg("PAY_METHOD", "결제 수단", true),
  cg("REGION", "지역", true, "광역 단위"),
];

function cd(
  groupCode: string,
  code: string,
  codeName: string,
  sortOrder: number,
  useYn = true,
  remark = "",
): CodeDetail {
  return { groupCode, code, codeName, sortOrder, useYn, remark, createdAt: T1, updatedAt: T1 };
}

/** 그룹별 상세코드 3~6건 */
export const initialCodeDetails: CodeDetail[] = [
  cd("USER_STATUS", "ACTIVE", "활성", 1),
  cd("USER_STATUS", "LOCKED", "잠김", 2),
  cd("USER_STATUS", "WITHDRAWN", "탈퇴", 3),

  cd("ORDER_STATUS", "ORDERED", "주문접수", 1),
  cd("ORDER_STATUS", "PAID", "결제완료", 2),
  cd("ORDER_STATUS", "SHIPPING", "배송중", 3),
  cd("ORDER_STATUS", "DELIVERED", "배송완료", 4),
  cd("ORDER_STATUS", "CANCELED", "취소", 5),

  cd("PAY_METHOD", "CARD", "신용카드", 1),
  cd("PAY_METHOD", "BANK", "계좌이체", 2),
  cd("PAY_METHOD", "VBANK", "가상계좌", 3),
  cd("PAY_METHOD", "POINT", "포인트", 4, false, "추후 도입 예정"),

  cd("REGION", "SEOUL", "서울", 1),
  cd("REGION", "BUSAN", "부산", 2),
  cd("REGION", "DAEGU", "대구", 3),
  cd("REGION", "INCHEON", "인천", 4),
  cd("REGION", "GWANGJU", "광주", 5),
  cd("REGION", "DAEJEON", "대전", 6),
];
