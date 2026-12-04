import type { Pool, PoolClient } from "pg";

/**
 * 시스템 설정값 (data-model.md "시스템 설정 코드", D-032·D-034, tech-design.md 3장).
 * cd_dtl 의 SYS_CONFIG 코드값(cd_val)을 요청마다 DB 에서 읽는다. 그래서 코드 관리에서 바꾸면 다음 요청부터 반영된다.
 * 값이 없거나 1 이상의 정수가 아니면(상세코드 행 삭제·미사용, SYS_CONFIG 코드 자체 미사용 포함) 기본값을 쓴다.
 * 판단 규칙은 승인된 4차 목업 lib/sysConfig.ts 와 같다.
 */

type Db = Pick<Pool | PoolClient, "query">;

export const SYS_CONFIG_CD = "SYS_CONFIG";
/** 로그인 실패 허용 횟수 기본값 (R-028) */
export const DEFAULT_LOGIN_FAIL_LIMIT = 5;
/** 비밀번호 변경 주기(개월) 기본값 (R-029) */
export const DEFAULT_PWD_CHG_CYCLE = 12;

async function readPositiveInt(db: Db, dtlCd: string, fallback: number): Promise<number> {
  const { rows } = await db.query<{ cd_val: string | null }>(
    `SELECT d.cd_val
     FROM cd_dtl d JOIN cd_mst m ON m.cd = d.cd
     WHERE d.cd = $1 AND d.dtl_cd = $2 AND d.use_yn AND m.use_yn`,
    [SYS_CONFIG_CD, dtlCd],
  );
  const v = (rows[0]?.cd_val ?? "").trim();
  if (!/^\d+$/.test(v)) return fallback;
  const n = Number(v);
  return Number.isSafeInteger(n) && n >= 1 ? n : fallback;
}

/** 로그인 실패 허용 횟수 (SYS_CONFIG/LOGIN_FAIL_LIMIT) */
export function getLoginFailLimit(db: Db): Promise<number> {
  return readPositiveInt(db, "LOGIN_FAIL_LIMIT", DEFAULT_LOGIN_FAIL_LIMIT);
}

/** 비밀번호 변경 주기(개월) (SYS_CONFIG/PWD_CHG_CYCLE) */
export function getPwdChgCycle(db: Db): Promise<number> {
  return readPositiveInt(db, "PWD_CHG_CYCLE", DEFAULT_PWD_CHG_CYCLE);
}

/** 마지막 비밀번호 변경일시 + 주기(개월) ≤ 지금이면 true (tech-design.md 3장). 목업 isPwdChangeDue 와 같은 계산 */
export function isPwdChangeDue(pwdChgDt: Date | string, cycleMonths: number, now = new Date()): boolean {
  const due = new Date(pwdChgDt);
  if (Number.isNaN(due.getTime())) return false;
  due.setMonth(due.getMonth() + cycleMonths);
  return due.getTime() <= now.getTime();
}
