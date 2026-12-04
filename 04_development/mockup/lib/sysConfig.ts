/**
 * 시스템 설정값 (data-model.md "시스템 설정 코드", D-032·D-033).
 * cd_dtl 의 SYS_CONFIG 코드값(cd_val)에서 읽는다. 코드 관리 화면에서 바꾸면 다음 판단부터 바로 반영된다.
 * 값이 없거나 1 이상의 정수가 아니면(상세코드 행 삭제·미사용, SYS_CONFIG 코드 자체 미사용 포함) 기본값을 쓴다 (D-034).
 */

import { SYS_CONFIG_CD } from "./mockData";
import type { CdDtl, CdMst, UserMst } from "./types";

/** 로그인 실패 허용 횟수 기본값 (R-028) */
export const DEFAULT_LOGIN_FAIL_LIMIT = 5;
/** 비밀번호 변경 주기(개월) 기본값 (R-029) */
export const DEFAULT_PWD_CHG_CYCLE = 12;

function readPositiveInt(cdMst: CdMst[], cdDtl: CdDtl[], dtlCd: string, fallback: number): number {
  const mst = cdMst.find((m) => m.cd === SYS_CONFIG_CD);
  if (!mst || !mst.useYn) return fallback;
  const row = cdDtl.find((d) => d.cd === SYS_CONFIG_CD && d.dtlCd === dtlCd);
  if (!row || !row.useYn) return fallback;
  const v = (row.cdVal ?? "").trim();
  if (!/^\d+$/.test(v)) return fallback;
  const n = Number(v);
  return Number.isSafeInteger(n) && n >= 1 ? n : fallback;
}

/** 로그인 실패 허용 횟수 (SYS_CONFIG/LOGIN_FAIL_LIMIT) */
export function getLoginFailLimit(cdMst: CdMst[], cdDtl: CdDtl[]): number {
  return readPositiveInt(cdMst, cdDtl, "LOGIN_FAIL_LIMIT", DEFAULT_LOGIN_FAIL_LIMIT);
}

/** 비밀번호 변경 주기(개월) (SYS_CONFIG/PWD_CHG_CYCLE) */
export function getPwdChgCycle(cdMst: CdMst[], cdDtl: CdDtl[]): number {
  return readPositiveInt(cdMst, cdDtl, "PWD_CHG_CYCLE", DEFAULT_PWD_CHG_CYCLE);
}

/** 마지막 비밀번호 변경일시 + 주기(개월) ≤ 지금이면 true (tech-design.md 3장) */
export function isPwdChangeDue(user: UserMst, cycleMonths: number, now = new Date()): boolean {
  const due = new Date(user.pwdChgDt);
  if (Number.isNaN(due.getTime())) return false;
  due.setMonth(due.getMonth() + cycleMonths);
  return due.getTime() <= now.getTime();
}
