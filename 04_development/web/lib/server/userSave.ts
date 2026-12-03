import type { PoolClient } from "pg";
import type { SaveRowError, SaveSection } from "../codeRules";
import type { RoleCd, UserMst } from "../types";
import { userNmIssue } from "../userRules";
import { iso, readSections, ValidationFailed, VALIDATION_FAILED_MESSAGE } from "./codeSave";
import { withTransaction } from "./db";
import { BAD_REQUEST_MESSAGE, errorJson } from "./http";
import type { SessionUser } from "./session";

/**
 * 사용자(user_mst) 일괄 저장 (SCR-004, tech-design.md 5장).
 * 요청: { updated: [{ userId, userNm, roleCd }], deleted: [{ userId }] }. 추가는 없다(회원가입으로만, D-019).
 * - 한 번의 저장은 트랜잭션 하나. 하나라도 실패하면 전부 되돌리고 오류 행을 알려준다.
 * - 본인 계정 삭제와 본인 권한 변경은 서버에서도 거절한다.
 * - 비밀번호는 다루지 않는다.
 */

export const SELF_DELETE_BLOCKED = "본인 계정은 삭제할 수 없습니다.";
export const SELF_ROLE_CHANGE_BLOCKED = "본인 권한은 바꿀 수 없습니다.";
export const USER_NOT_FOUND = "저장된 데이터에 없는 사용자입니다. 다시 조회하세요.";
export const USER_CREATE_NOT_ALLOWED = "사용자 추가는 회원가입으로만 할 수 있습니다.";

export const USER_COLUMNS = "user_id, email, user_nm, role_cd, reg_dt, upd_dt";

export function userToApi(r: Record<string, unknown>): UserMst {
  return {
    userId: Number(r.user_id),
    email: String(r.email),
    userNm: String(r.user_nm),
    roleCd: r.role_cd as RoleCd,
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
          await client.query<{ user_id: string; email: string; role_cd: RoleCd }>(
            "SELECT user_id, email, role_cd FROM user_mst WHERE user_id = ANY($1) FOR UPDATE",
            [ids],
          )
        ).rows.map((r) => [Number(r.user_id), r]),
      );

      const errors: SaveRowError[] = [];
      const push = (section: SaveSection, index: number, key: string, message: string) =>
        errors.push({ section, index, key, message });
      const keyFor = (id: number | null) => (id !== null ? (existing.get(id)?.email ?? String(id)) : "");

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

      // ---------- 수정 대상 ----------
      const updatedRows: { userId: number; userNm: string; roleCd: RoleCd }[] = [];
      sections.updated.forEach((item, i) => {
        const id = idOf(item);
        const nm = item.userNm;
        const role = item.roleCd;
        if (id === null || typeof nm !== "string" || (role !== "ADMIN" && role !== "USER"))
          return push("updated", i, keyFor(id), BAD_REQUEST_MESSAGE);
        const key = keyFor(id);
        const issues: string[] = [];
        const nmIssue = userNmIssue(nm);
        if (nmIssue) issues.push(nmIssue);
        const cur = existing.get(id);
        if ((count.get(id) ?? 0) > 1)
          issues.push("같은 사용자를 한 번에 여러 번 수정하거나 삭제할 수 없습니다.");
        if (!cur) issues.push(USER_NOT_FOUND);
        else if (id === me.userId && role !== cur.role_cd) issues.push(SELF_ROLE_CHANGE_BLOCKED);
        issues.forEach((m) => push("updated", i, key, m));
        updatedRows.push({ userId: id, userNm: nm.trim(), roleCd: role });
      });

      if (errors.length > 0) throw new ValidationFailed(400, VALIDATION_FAILED_MESSAGE, errors);

      // ---------- 저장 ----------
      if (deletedIds.length > 0) {
        await client.query("DELETE FROM user_mst WHERE user_id = ANY($1)", [deletedIds]);
      }
      const saved: UserMst[] = [];
      for (const r of updatedRows) {
        const res = await client.query(
          `UPDATE user_mst SET user_nm = $2, role_cd = $3, upd_dt = now() WHERE user_id = $1 RETURNING ${USER_COLUMNS}`,
          [r.userId, r.userNm, r.roleCd],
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
