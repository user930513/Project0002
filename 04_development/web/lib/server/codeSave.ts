import type { PoolClient } from "pg";
import {
  type CodeRuleLabels,
  type SaveRowError,
  type SaveSection,
  CD_HAS_DTL,
  CD_VAL_MAX_LENGTH,
  CD_VAL_TOO_LONG,
  codeFieldIssues,
} from "../codeRules";
import { pgErrorCode, withTransaction } from "./db";
import { BAD_REQUEST_MESSAGE, errorJson } from "./http";
import type { SessionUser } from "./session";

/**
 * 코드성 테이블(키 + 이름 + 정렬순서 + 사용여부 [+ 비고] [+ 추가 컬럼]) 일괄 저장.
 * cd_mst, cd_dtl, role_mst, user_grp, menu_mst, menu_dtl 이 같은 처리를 쓴다.
 * 요청: { created: [], updated: [], deleted: [] }
 * - 한 번의 저장은 트랜잭션 하나. 하나라도 실패하면 전부 되돌리고 오류 행을 알려준다(tech-design.md 5장).
 * - 화면과 같은 검증(필수값, 길이, 중복, 정렬순서 숫자)을 서버에서 다시 하고,
 *   테이블별 규칙(삭제 제한·본인 보호·핵심 화면 보호 등)은 spec.check 에서 한다.
 * - 처리 순서: 검증 → 삭제 → 수정 → 신규. (화면처럼 같은 저장에서 지운 코드를 다시 추가할 수 있다)
 */

/** 키·이름 말고 화면에서 편집하는 컬럼 (예: 롤의 레벨, 그룹의 롤, 소메뉴의 경로) */
export interface ExtraField {
  /** 요청 JSON 의 필드 이름 */
  field: string;
  /** 테이블 컬럼 이름 */
  col: string;
  /** 값 타입 확인·정리. 타입이 틀리면 INVALID (요청 형식 오류) */
  parse: (v: unknown) => unknown;
}
export const INVALID = Symbol("invalid");

export interface CleanRow {
  key: string;
  name: string;
  sortOrd: number;
  useYn: boolean;
  rmk: string | null;
  /** ExtraField 값 (field 이름 → 값) */
  extra: Record<string, unknown>;
}

/** 테이블별 추가 검증에 넘기는 값 */
export interface SaveCheckContext {
  client: PoolClient;
  me: SessionUser;
  /** 상위 행 아래만 저장할 때 상위 키 (상세코드의 코드, 소메뉴의 대메뉴) */
  scopeValue?: string;
  /** 저장된 행 (키 → 행. DB 컬럼 이름 그대로). 저장하는 동안 잠겨 있다 */
  existing: Map<string, Record<string, unknown>>;
  /** 형식이 맞고 저장된 데이터에 있는 삭제 대상 */
  deleted: { index: number; key: string }[];
  /** 형식이 맞는 수정 대상 */
  updated: { index: number; row: CleanRow }[];
  /** 형식이 맞는 신규 대상 */
  created: { index: number; row: CleanRow }[];
  push: (section: SaveSection, index: number, key: string, message: string) => void;
}

export interface CodeTableSpec<T> {
  table: string;
  keyCol: string;
  nameCol: string;
  /** 요청 JSON 의 키·이름 필드 이름 */
  keyField: string;
  nameField: string;
  labels: CodeRuleLabels;
  /** 비고(rmk) 컬럼이 있는지. 기본 true (menu_mst, menu_dtl 은 없음) */
  hasRmk?: boolean;
  extras?: ExtraField[];
  /** SELECT·RETURNING 에 쓸 컬럼 목록 */
  columns: string;
  toApi: (row: Record<string, unknown>) => T;
  /** 테이블별 추가 검증 (DB 를 조회할 수 있다). 오류는 ctx.push 로 알린다 */
  check?: (ctx: SaveCheckContext) => Promise<void>;
  /** 검증 뒤 FK 위반(23503)이 났을 때 문구 (다른 사용자가 먼저 바꾼 경우 등) */
  fkMessage: string;
  /** 검증 뒤 UNIQUE 위반(23505)이 났을 때 문구. 기본은 키 중복 문구 */
  uniqueMessage?: string;
}

/** 상위 행 아래의 행만 다루는 저장 (상세코드: 코드 아래, 소메뉴: 대메뉴 아래) */
export interface SaveScope {
  col: string;
  value: string;
  parentTable: string;
  parentCol: string;
  notFoundMessage: string;
}

export const VALIDATION_FAILED_MESSAGE = "입력 오류가 있어 저장하지 않았습니다.";
export const CD_NOT_FOUND_MESSAGE = "코드를 찾을 수 없습니다. 다시 조회하세요.";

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
  const extra: Record<string, unknown> = {};
  for (const ex of spec.extras ?? []) {
    const v = ex.parse(item[ex.field]);
    if (v === INVALID) return null;
    extra[ex.field] = v;
  }
  return {
    key: key.trim(),
    name: name.trim(),
    sortOrd,
    useYn,
    rmk: spec.hasRmk !== false && typeof rmk === "string" && rmk.trim() !== "" ? rmk : null,
    extra,
  };
}

export async function saveCodeRows<T>(
  body: Record<string, unknown> | null,
  spec: CodeTableSpec<T>,
  me: SessionUser,
  scope?: SaveScope,
): Promise<Response> {
  const sections = body ? readSections(body) : null;
  if (!sections) return errorJson(400, BAD_REQUEST_MESSAGE);

  const { keyLabel } = spec.labels;
  const hasRmk = spec.hasRmk !== false;
  const extras = spec.extras ?? [];
  const scopeParams = scope ? [scope.value] : [];

  try {
    const result = await withTransaction(async (client: PoolClient) => {
      if (scope) {
        // 상위 행이 있어야 하고, 저장하는 동안 상위 행이 지워지지 않게 잠근다
        const g = await client.query(
          `SELECT 1 FROM ${scope.parentTable} WHERE ${scope.parentCol} = $1 FOR SHARE`,
          [scope.value],
        );
        if (g.rowCount === 0) throw new ValidationFailed(404, scope.notFoundMessage, []);
      }

      // 저장된 행. 저장하는 동안 다른 저장이 바꾸지 않도록 잠근다
      const existing = new Map(
        (
          await client.query(
            `SELECT ${spec.columns} FROM ${spec.table} WHERE true${scope ? ` AND ${scope.col} = $1` : ""} FOR UPDATE`,
            scopeParams,
          )
        ).rows.map((r) => [String(r[spec.keyCol]), r as Record<string, unknown>]),
      );

      const errors: SaveRowError[] = [];
      const push = (section: SaveSection, index: number, key: string, message: string) =>
        errors.push({ section, index, key, message });
      const checkCtx: SaveCheckContext = {
        client,
        me,
        scopeValue: scope?.value,
        existing,
        deleted: [],
        updated: [],
        created: [],
        push,
      };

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
        checkCtx.deleted.push({ index: i, key: k });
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
        checkCtx.updated.push({ index: i, row });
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
        checkCtx.created.push({ index: i, row });
      });

      // ---------- 테이블별 규칙 ----------
      if (spec.check) await spec.check(checkCtx);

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
        const params: unknown[] = [r.key];
        const sets: string[] = [];
        const set = (col: string, v: unknown) => {
          params.push(v);
          sets.push(`${col} = $${params.length}`);
        };
        set(spec.nameCol, r.name);
        set("use_yn", r.useYn);
        if (hasRmk) set("rmk", r.rmk);
        if (spec.labels.hasSortOrder) set("sort_ord", r.sortOrd);
        for (const ex of extras) set(ex.col, r.extra[ex.field]);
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
        const cols = [spec.keyCol, spec.nameCol, "use_yn"];
        const vals: unknown[] = [r.key, r.name, r.useYn];
        if (hasRmk) {
          cols.push("rmk");
          vals.push(r.rmk);
        }
        if (spec.labels.hasSortOrder) {
          cols.push("sort_ord");
          vals.push(r.sortOrd);
        }
        for (const ex of extras) {
          cols.push(ex.col);
          vals.push(r.extra[ex.field]);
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
      return errorJson(
        409,
        spec.uniqueMessage ?? `${keyLabel}가 중복되어 저장하지 않았습니다. 다시 조회한 뒤 저장하세요.`,
      );
    if (code === "23503") return errorJson(409, spec.fkMessage);
    throw e;
  }
}

// ---------- 값 정리 도우미 ----------

export function iso(v: unknown): string {
  return v instanceof Date ? v.toISOString() : String(v ?? "");
}

/** 문자열 값 (앞뒤 공백 제거). 문자열이 아니면 INVALID */
export function parseText(v: unknown): unknown {
  return typeof v === "string" ? v.trim() : INVALID;
}

/** 선택 입력 문자열 (비고와 같은 처리): 없거나 빈 값이면 null, 문자열이 아니면 INVALID */
export function parseOptionalText(v: unknown): unknown {
  if (v === undefined || v === null) return null;
  if (typeof v !== "string") return INVALID;
  return v.trim() === "" ? null : v;
}

// ---------- 테이블별 설정: 코드 관리 (SCR-005) ----------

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
  fkMessage: CD_HAS_DTL,
};

export const cdDtlSpec: CodeTableSpec<import("../types").CdDtl> = {
  table: "cd_dtl",
  keyCol: "dtl_cd",
  nameCol: "dtl_cd_nm",
  keyField: "dtlCd",
  nameField: "dtlCdNm",
  labels: { keyLabel: "상세코드", nameLabel: "상세코드명", hasSortOrder: true },
  // 코드값: 선택, 최대 100자. 시스템 설정값 등에 쓴다 (D-032)
  extras: [{ field: "cdVal", col: "cd_val", parse: parseOptionalText }],
  columns: "cd, dtl_cd, dtl_cd_nm, cd_val, sort_ord, use_yn, rmk, reg_dt, upd_dt",
  toApi: (r) => ({
    cd: String(r.cd),
    dtlCd: String(r.dtl_cd),
    dtlCdNm: String(r.dtl_cd_nm),
    cdVal: (r.cd_val as string | null) ?? "",
    sortOrd: Number(r.sort_ord),
    useYn: Boolean(r.use_yn),
    rmk: (r.rmk as string | null) ?? "",
    regDt: iso(r.reg_dt),
    updDt: iso(r.upd_dt),
  }),
  fkMessage: CD_NOT_FOUND_MESSAGE,
  async check(ctx) {
    for (const [section, list] of [
      ["created", ctx.created],
      ["updated", ctx.updated],
    ] as const) {
      for (const { index, row } of list) {
        const v = row.extra.cdVal;
        if (typeof v === "string" && v.length > CD_VAL_MAX_LENGTH) ctx.push(section, index, row.key, CD_VAL_TOO_LONG);
      }
    }
  },
};

/** 상세코드 저장 범위: 코드 아래 */
export function cdScope(cd: string): SaveScope {
  return { col: "cd", value: cd, parentTable: "cd_mst", parentCol: "cd", notFoundMessage: CD_NOT_FOUND_MESSAGE };
}
