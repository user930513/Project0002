import type { PoolClient } from "pg";
import {
  type CodeRuleLabels,
  type SaveRowError,
  type SaveSection,
  CD_HAS_DTL,
  codeFieldIssues,
} from "../codeRules";
import { pgErrorCode, withTransaction } from "./db";
import { BAD_REQUEST_MESSAGE, errorJson } from "./http";

/**
 * 코드성 테이블(cd_mst, cd_dtl) 일괄 저장.
 * 요청: { created: [], updated: [], deleted: [] }
 * - 한 번의 저장은 트랜잭션 하나. 하나라도 실패하면 전부 되돌리고 오류 행을 알려준다(tech-design.md 5장).
 * - 화면과 같은 검증(필수값, 길이, 중복, 정렬순서 숫자)을 서버에서 다시 한다.
 * - 처리 순서: 검증 → 삭제 → 수정 → 신규. (화면처럼 같은 저장에서 지운 코드를 다시 추가할 수 있다)
 */

export interface CodeTableSpec<T> {
  table: "cd_mst" | "cd_dtl";
  keyCol: string;
  nameCol: string;
  /** 요청 JSON 의 키·이름 필드 이름 */
  keyField: string;
  nameField: string;
  labels: CodeRuleLabels;
  /** SELECT·RETURNING 에 쓸 컬럼 목록 */
  columns: string;
  toApi: (row: Record<string, unknown>) => T;
}

export const VALIDATION_FAILED_MESSAGE = "입력 오류가 있어 저장하지 않았습니다.";
export const CD_NOT_FOUND_MESSAGE = "코드를 찾을 수 없습니다. 다시 조회하세요.";

interface CleanRow {
  key: string;
  name: string;
  sortOrd: number;
  useYn: boolean;
  rmk: string | null;
}

export class ValidationFailed extends Error {
  constructor(
    public status: number,
    public errorMessage: string,
    public rowErrors: SaveRowError[],
  ) {
    super(errorMessage);
  }
}

export function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** 요청 본문에서 created/updated/deleted 배열을 꺼낸다. 형식이 틀리면 null */
export function readSections(body: Record<string, unknown>) {
  const out: Record<SaveSection, Record<string, unknown>[]> = { created: [], updated: [], deleted: [] };
  for (const s of ["created", "updated", "deleted"] as const) {
    const v = body[s];
    if (v === undefined) continue;
    if (!Array.isArray(v) || !v.every(isObject)) return null;
    out[s] = v;
  }
  return out;
}

function keyOf(item: Record<string, unknown>, keyField: string): string {
  const v = item[keyField];
  return typeof v === "string" ? v.trim() : "";
}

/** 신규·수정 행의 값 타입 확인. 맞으면 CleanRow, 틀리면 null */
function toCleanRow<T>(item: Record<string, unknown>, spec: CodeTableSpec<T>): CleanRow | null {
  const key = item[spec.keyField];
  const name = item[spec.nameField];
  const rmk = item.rmk;
  const useYn = item.useYn;
  if (typeof key !== "string" || typeof name !== "string" || typeof useYn !== "boolean") return null;
  if (rmk !== undefined && rmk !== null && typeof rmk !== "string") return null;
  let sortOrd = 0;
  if (spec.labels.hasSortOrder) {
    const so = item.sortOrd;
    if (so !== null && typeof so !== "number") return null;
    sortOrd = so as number;
  }
  return {
    key: key.trim(),
    name: name.trim(),
    sortOrd,
    useYn,
    rmk: typeof rmk === "string" && rmk.trim() !== "" ? rmk : null,
  };
}

export async function saveCodeRows<T>(
  body: Record<string, unknown> | null,
  spec: CodeTableSpec<T>,
  scope?: { col: "cd"; value: string },
): Promise<Response> {
  const sections = body ? readSections(body) : null;
  if (!sections) return errorJson(400, BAD_REQUEST_MESSAGE);

  const { keyLabel } = spec.labels;
  const scopeParams = scope ? [scope.value] : [];

  try {
    const result = await withTransaction(async (client: PoolClient) => {
      if (scope) {
        // 상세코드: 코드가 있어야 하고, 저장하는 동안 코드가 지워지지 않게 잠근다
        const g = await client.query("SELECT 1 FROM cd_mst WHERE cd = $1 FOR SHARE", [scope.value]);
        if (g.rowCount === 0) throw new ValidationFailed(404, CD_NOT_FOUND_MESSAGE, []);
      }

      const existing = new Set(
        (
          await client.query<{ k: string }>(
            `SELECT ${spec.keyCol} AS k FROM ${spec.table} WHERE true${scope ? ` AND ${scope.col} = $1` : ""}`,
            scopeParams,
          )
        ).rows.map((r) => r.k),
      );

      const errors: SaveRowError[] = [];
      const push = (section: SaveSection, index: number, key: string, message: string) =>
        errors.push({ section, index, key, message });

      // ---------- 삭제 대상 ----------
      const deletedKeys: string[] = [];
      const deletedCount = new Map<string, number>();
      for (const item of sections.deleted) {
        const k = keyOf(item, spec.keyField);
        if (k) deletedCount.set(k, (deletedCount.get(k) ?? 0) + 1);
      }
      sections.deleted.forEach((item, i) => {
        const k = keyOf(item, spec.keyField);
        if (!k) return push("deleted", i, "", BAD_REQUEST_MESSAGE);
        if ((deletedCount.get(k) ?? 0) > 1) return push("deleted", i, k, `${keyLabel} "${k}"가 중복됩니다.`);
        if (!existing.has(k))
          return push("deleted", i, k, `저장된 데이터에 없는 ${keyLabel}입니다. 다시 조회하세요.`);
        deletedKeys.push(k);
      });

      // 상세코드가 있는 코드 삭제 막기 (DB 제약 ON DELETE RESTRICT 와 함께)
      if (spec.table === "cd_mst" && deletedKeys.length > 0) {
        const withDetails = new Set(
          (
            await client.query<{ k: string }>("SELECT DISTINCT cd AS k FROM cd_dtl WHERE cd = ANY($1)", [
              deletedKeys,
            ])
          ).rows.map((r) => r.k),
        );
        sections.deleted.forEach((item, i) => {
          const k = keyOf(item, spec.keyField);
          if (withDetails.has(k)) push("deleted", i, k, CD_HAS_DTL);
        });
      }
      const deletedSet = new Set(deletedKeys);

      // ---------- 수정 대상 ----------
      const updatedRows: CleanRow[] = [];
      const updatedCount = new Map<string, number>();
      for (const item of sections.updated) {
        const k = keyOf(item, spec.keyField);
        if (k) updatedCount.set(k, (updatedCount.get(k) ?? 0) + 1);
      }
      sections.updated.forEach((item, i) => {
        const row = toCleanRow(item, spec);
        if (!row) return push("updated", i, keyOf(item, spec.keyField), BAD_REQUEST_MESSAGE);
        const issues = codeFieldIssues(row, spec.labels, (updatedCount.get(row.key) ?? 0) > 1);
        if (row.key && !existing.has(row.key))
          issues.push(`저장된 데이터에 없는 ${keyLabel}입니다. 다시 조회하세요.`);
        if (deletedCount.has(row.key)) issues.push(`같은 ${keyLabel}를 한 번에 수정하고 삭제할 수 없습니다.`);
        issues.forEach((m) => push("updated", i, row.key, m));
        updatedRows.push(row);
      });

      // ---------- 신규 대상 ----------
      const createdRows: CleanRow[] = [];
      const createdCount = new Map<string, number>();
      for (const item of sections.created) {
        const k = keyOf(item, spec.keyField);
        if (k) createdCount.set(k, (createdCount.get(k) ?? 0) + 1);
      }
      sections.created.forEach((item, i) => {
        const row = toCleanRow(item, spec);
        if (!row) return push("created", i, keyOf(item, spec.keyField), BAD_REQUEST_MESSAGE);
        const dup =
          (createdCount.get(row.key) ?? 0) > 1 || (existing.has(row.key) && !deletedSet.has(row.key));
        codeFieldIssues(row, spec.labels, dup).forEach((m) => push("created", i, row.key, m));
        createdRows.push(row);
      });

      if (errors.length > 0) throw new ValidationFailed(400, VALIDATION_FAILED_MESSAGE, errors);

      // ---------- 저장 ----------
      if (deletedKeys.length > 0) {
        await client.query(
          `DELETE FROM ${spec.table} WHERE ${spec.keyCol} = ANY($1)${scope ? ` AND ${scope.col} = $2` : ""}`,
          [deletedKeys, ...scopeParams],
        );
      }

      const saved: T[] = [];
      for (const r of updatedRows) {
        const sets = [`${spec.nameCol} = $2`, "use_yn = $3", "rmk = $4"];
        const params: unknown[] = [r.key, r.name, r.useYn, r.rmk];
        if (spec.labels.hasSortOrder) {
          params.push(r.sortOrd);
          sets.push(`sort_ord = $${params.length}`);
        }
        let where = `${spec.keyCol} = $1`;
        if (scope) {
          params.push(scope.value);
          where += ` AND ${scope.col} = $${params.length}`;
        }
        const res = await client.query(
          `UPDATE ${spec.table} SET ${sets.join(", ")}, upd_dt = now() WHERE ${where} RETURNING ${spec.columns}`,
          params,
        );
        saved.push(spec.toApi(res.rows[0]));
      }

      for (const r of createdRows) {
        const cols = [spec.keyCol, spec.nameCol, "use_yn", "rmk"];
        const vals: unknown[] = [r.key, r.name, r.useYn, r.rmk];
        if (spec.labels.hasSortOrder) {
          cols.push("sort_ord");
          vals.push(r.sortOrd);
        }
        if (scope) {
          cols.push(scope.col);
          vals.push(scope.value);
        }
        const res = await client.query(
          `INSERT INTO ${spec.table} (${cols.join(", ")}) VALUES (${vals.map((_, i) => `$${i + 1}`).join(", ")})
           RETURNING ${spec.columns}`,
          vals,
        );
        saved.push(spec.toApi(res.rows[0]));
      }

      return {
        counts: { created: createdRows.length, updated: updatedRows.length, deleted: deletedKeys.length },
        saved,
      };
    });

    const { created, updated, deleted } = result.counts;
    return Response.json({
      message: `저장했습니다. (신규 ${created}건, 수정 ${updated}건, 삭제 ${deleted}건)`,
      ...result,
    });
  } catch (e) {
    if (e instanceof ValidationFailed) return errorJson(e.status, e.errorMessage, e.rowErrors);
    // 검증 뒤에 다른 사용자가 먼저 바꾼 경우 등. 트랜잭션은 이미 되돌렸다
    const code = pgErrorCode(e);
    if (code === "23505")
      return errorJson(409, `${keyLabel}가 중복되어 저장하지 않았습니다. 다시 조회한 뒤 저장하세요.`);
    if (code === "23503") return errorJson(409, spec.table === "cd_mst" ? CD_HAS_DTL : CD_NOT_FOUND_MESSAGE);
    throw e;
  }
}

// ---------- 테이블별 설정 ----------

export function iso(v: unknown): string {
  return v instanceof Date ? v.toISOString() : String(v ?? "");
}

export const cdMstSpec: CodeTableSpec<import("../types").CdMst> = {
  table: "cd_mst",
  keyCol: "cd",
  nameCol: "cd_nm",
  keyField: "cd",
  nameField: "cdNm",
  labels: { keyLabel: "코드", nameLabel: "코드명", hasSortOrder: true },
  columns: "cd, cd_nm, sort_ord, use_yn, rmk, reg_dt, upd_dt",
  toApi: (r) => ({
    cd: String(r.cd),
    cdNm: String(r.cd_nm),
    sortOrd: Number(r.sort_ord),
    useYn: Boolean(r.use_yn),
    rmk: (r.rmk as string | null) ?? "",
    regDt: iso(r.reg_dt),
    updDt: iso(r.upd_dt),
  }),
};

export const cdDtlSpec: CodeTableSpec<import("../types").CdDtl> = {
  table: "cd_dtl",
  keyCol: "dtl_cd",
  nameCol: "dtl_cd_nm",
  keyField: "dtlCd",
  nameField: "dtlCdNm",
  labels: { keyLabel: "상세코드", nameLabel: "상세코드명", hasSortOrder: true },
  columns: "cd, dtl_cd, dtl_cd_nm, sort_ord, use_yn, rmk, reg_dt, upd_dt",
  toApi: (r) => ({
    cd: String(r.cd),
    dtlCd: String(r.dtl_cd),
    dtlCdNm: String(r.dtl_cd_nm),
    sortOrd: Number(r.sort_ord),
    useYn: Boolean(r.use_yn),
    rmk: (r.rmk as string | null) ?? "",
    regDt: iso(r.reg_dt),
    updDt: iso(r.upd_dt),
  }),
};
