import type { PoolClient } from "pg";
import type { SaveRowError, SaveSection } from "../codeRules";
import type { UserMst } from "../types";
import { GRP_REQUIRED, SELF_DELETE_BLOCKED, SELF_GRP_CHANGE_BLOCKED } from "../permissionRules";
import { LOCK_ONLY_RELEASE, userNmIssue } from "../userRules";
import { iso, readSections, ValidationFailed, VALIDATION_FAILED_MESSAGE } from "./codeSave";
import { withTransaction } from "./db";
import { BAD_REQUEST_MESSAGE, errorJson } from "./http";
import type { SessionUser } from "./session";

/**
 * 사용자(user_mst) 일괄 저장 (SCR-004, tech-design.md 5장).
 * 요청: { updated: [{ userId, userNm, grpCd, lockYn }], deleted: [{ userId }] }. 추가는 없다(회원가입으로만, D-019).
 * - 한 번의 저장은 트랜잭션 하나. 하나라도 실패하면 전부 되돌리고 오류 행을 알려준다.
 * - 본인 계정 삭제와 본인 그룹 변경은 서버에서도 거절한다 (D-028).
 * - 그룹은 필수이고 저장된 그룹이어야 한다. 새로 고르는 그룹은 "사용"인 그룹만 (화면의 선택 목록과 같음).
 * - 잠금(lockYn)은 잠긴 계정을 false(정상)로 바꾸는 것(잠금 해제)만 받는다. 풀면 실패 횟수도 0 이 된다 (R-028, D-033).
 *   true(잠김)로 바꾸는 요청은 거절한다(관리자가 잠그는 기능 없음). lockYn 을 보내지 않으면 잠금은 그대로 둔다.
 * - 비밀번호는 다루지 않는다.
 * - 본인은 쿠키의 user_id 로 판단한다 (user_id 는 바뀌지 않는다).
 */

export const GRP_NOT_FOUND = "저장된 데이터에 없는 그룹입니다. 다시 조회하세요.";
export const GRP_UNUSED_PICK = "사용하지 않는 그룹은 고를 수 없습니다.";
export const USER_NOT_FOUND = "저장된 데이터에 없는 사용자입니다. 다시 조회하세요.";
export const USER_CREATE_NOT_ALLOWED = "사용자 추가는 회원가입으로만 할 수 있습니다.";

export const USER_COLUMNS =
  "user_id, login_id, email, login_fail_cnt, lock_yn, pwd_chg_dt, user_nm, grp_cd, reg_dt, upd_dt";

export function userToApi(r: Record<string, unknown>): UserMst {
  return {
    userId: Number(r.user_id),
    loginId: String(r.login_id),
    email: (r.email as string | null) ?? null,
    loginFailCnt: Number(r.login_fail_cnt),
    lockYn: Boolean(r.lock_yn),
    pwdChgDt: iso(r.pwd_chg_dt),
    userNm: String(r.user_nm),
    grpCd: String(r.grp_cd),
    regDt: iso(r.reg_dt),
    updDt: iso(r.upd_dt),
  };
}

function idOf(item: Record<string, unknown>): number | null {
  const v = item.userId;
  return typeof v === "number" && Number.isSafeInteger(v) && v > 0 ? v : null;
}

export async function saveUserRows(body: Record<string, unknown> | null, me: SessionUser): Promise<Response> {
  const sections = body ? readSections(body) : null;
  if (!sections) return errorJson(400, BAD_REQUEST_MESSAGE);
  if (sections.created.length > 0) return errorJson(400, USER_CREATE_NOT_ALLOWED);

  try {
    const result = await withTransaction(async (client: PoolClient) => {
      const ids = [...sections.updated, ...sections.deleted].map(idOf).filter((v): v is number => v !== null);
      // 저장하는 동안 대상 사용자가 바뀌지 않도록 잠근다
      const existing = new Map(
        (
          await client.query<{ user_id: string; login_id: string; grp_cd: string; lock_yn: boolean }>(
            "SELECT user_id, login_id, grp_cd, lock_yn FROM user_mst WHERE user_id = ANY($1) FOR UPDATE",
            [ids],
          )
        ).rows.map((r) => [Number(r.user_id), r]),
      );

      const errors: SaveRowError[] = [];
      const push = (section: SaveSection, index: number, key: string, message: string) =>
        errors.push({ section, index, key, message });
      const keyFor = (id: number | null) => (id !== null ? (existing.get(id)?.login_id ?? String(id)) : "");

      const count = new Map<number, number>();
      for (const item of [...sections.updated, ...sections.deleted]) {
        const id = idOf(item);
        if (id !== null) count.set(id, (count.get(id) ?? 0) + 1);
      }

      // ---------- 삭제 대상 ----------
      const deletedIds: number[] = [];
      sections.deleted.forEach((item, i) => {
        const id = idOf(item);
        if (id === null) return push("deleted", i, "", BAD_REQUEST_MESSAGE);
        const key = keyFor(id);
        if ((count.get(id) ?? 0) > 1)
          return push("deleted", i, key, "같은 사용자를 한 번에 여러 번 수정하거나 삭제할 수 없습니다.");
        if (!existing.has(id)) return push("deleted", i, key, USER_NOT_FOUND);
        if (id === me.userId) return push("deleted", i, key, SELF_DELETE_BLOCKED);
        deletedIds.push(id);
      });

      // 고르는 그룹 (저장하는 동안 지워지지 않게 잠근다)
      const grpCds = sections.updated
        .map((item) => (typeof item.grpCd === "string" ? item.grpCd.trim() : ""))
        .filter(Boolean);
      const groups = new Map(
        (
          await client.query<{ grp_cd: string; use_yn: boolean }>(
            "SELECT grp_cd, use_yn FROM user_grp WHERE grp_cd = ANY($1) FOR SHARE",
            [grpCds],
          )
        ).rows.map((r) => [r.grp_cd, r.use_yn]),
      );

      // ---------- 수정 대상 ----------
      const updatedRows: { userId: number; userNm: string; grpCd: string; unlock: boolean }[] = [];
      sections.updated.forEach((item, i) => {
        const id = idOf(item);
        const nm = item.userNm;
        const lockYn = item.lockYn;
        if (
          id === null ||
          typeof nm !== "string" ||
          typeof item.grpCd !== "string" ||
          (lockYn !== undefined && typeof lockYn !== "boolean")
        )
          return push("updated", i, keyFor(id), BAD_REQUEST_MESSAGE);
        const grp = item.grpCd.trim();
        const key = keyFor(id);
        const issues: string[] = [];
        const nmIssue = userNmIssue(nm);
        if (nmIssue) issues.push(nmIssue);
        const cur = existing.get(id);
        if ((count.get(id) ?? 0) > 1)
          issues.push("같은 사용자를 한 번에 여러 번 수정하거나 삭제할 수 없습니다.");
        if (!grp) issues.push(GRP_REQUIRED);
        else if (!groups.has(grp)) issues.push(GRP_NOT_FOUND);
        else if (!groups.get(grp) && grp !== cur?.grp_cd) issues.push(GRP_UNUSED_PICK);
        if (!cur) issues.push(USER_NOT_FOUND);
        else {
          if (id === me.userId && grp !== cur.grp_cd) issues.push(SELF_GRP_CHANGE_BLOCKED);
          // 잠금은 잠긴 계정을 정상으로 바꾸는 것만 (관리자가 잠그는 기능 없음)
          if (lockYn === true && !cur.lock_yn) issues.push(LOCK_ONLY_RELEASE);
        }
        issues.forEach((m) => push("updated", i, key, m));
        updatedRows.push({ userId: id, userNm: nm.trim(), grpCd: grp, unlock: lockYn === false && !!cur?.lock_yn });
      });

      if (errors.length > 0) throw new ValidationFailed(400, VALIDATION_FAILED_MESSAGE, errors);

      // ---------- 저장 ----------
      if (deletedIds.length > 0) {
        await client.query("DELETE FROM user_mst WHERE user_id = ANY($1)", [deletedIds]);
      }
      const saved: UserMst[] = [];
      for (const r of updatedRows) {
        // 잠금 해제: 잠금을 풀고 실패 횟수를 0 으로. 관리자가 저장하는 것이므로 수정일시도 갱신한다 (D-034)
        const res = await client.query(
          `UPDATE user_mst
           SET user_nm = $2, grp_cd = $3, upd_dt = now()
               ${r.unlock ? ", lock_yn = false, login_fail_cnt = 0" : ""}
           WHERE user_id = $1 RETURNING ${USER_COLUMNS}`,
          [r.userId, r.userNm, r.grpCd],
        );
        saved.push(userToApi(res.rows[0]));
      }
      return { counts: { created: 0, updated: updatedRows.length, deleted: deletedIds.length }, saved };
    });

    const { updated, deleted } = result.counts;
    return Response.json({ message: `저장했습니다. (수정 ${updated}건, 삭제 ${deleted}건)`, ...result });
  } catch (e) {
    if (e instanceof ValidationFailed) return errorJson(e.status, e.errorMessage, e.rowErrors);
    throw e;
  }
}
