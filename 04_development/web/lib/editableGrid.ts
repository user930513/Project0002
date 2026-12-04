"use client";

/**
 * grid 편집 공통 규칙 (03_design/screen-design.md 5장) 을 구현하는 도우미.
 * - 행 추가: 맨 위에 빈 행, 상태 "신규"
 * - 수정: 셀 더블클릭, 상태 "수정"
 * - 행 삭제: 상태 "삭제". 신규 행은 바로 없앰
 * - 저장: 저장 전 필수값·중복 검사
 */

import { useCallback, useMemo, useRef, useState } from "react";
import {
  AllCommunityModule,
  ModuleRegistry,
  themeQuartz,
  type CellValueChangedEvent,
  type ColDef,
  type EditableCallbackParams,
  type GridApi,
  type ICellEditorComp,
  type ICellEditorParams,
  type ValueFormatterParams,
} from "ag-grid-community";
import { ApiError, NETWORK_ERROR_MESSAGE } from "./api";
import { type SaveRowError, type SaveSection, codeFieldIssues } from "./codeRules";

ModuleRegistry.registerModules([AllCommunityModule]);

export const gridTheme = themeQuartz.withParams({
  fontSize: 13,
  headerFontSize: 13,
  rowHeight: 34,
  headerHeight: 36,
});

export const gridLocaleText = {
  noRowsToShow: "조회된 데이터가 없습니다.",
};

export type RowStatus = "" | "신규" | "수정" | "삭제";

export type EditRow<T> = T & { _rowId: string; _status: RowStatus };

let rowIdSeq = 0;
function nextRowId(prefix: string): string {
  rowIdSeq += 1;
  return `${prefix}-${rowIdSeq}`;
}

export function getRowIdOf<T>(params: { data: EditRow<T> }): string {
  return params.data._rowId;
}

export interface GridMessage {
  type: "info" | "error";
  text: string;
  details?: string[];
}

function toEditRows<T>(data: T[]): EditRow<T>[] {
  return data.map((d) => ({ ...d, _rowId: nextRowId("row"), _status: "" as RowStatus }));
}

/** 저장된 행에서 grid 용 필드(_rowId, _status)를 뗀다 */
export function stripRow<T>(row: EditRow<T>): T {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { _rowId, _status, ...rest } = row;
  return rest as unknown as T;
}

export function useEditableRows<T>(createEmpty: () => T, initialData: () => T[] = () => []) {
  const [rows, setRows] = useState<EditRow<T>[]>(() => toEditRows(initialData()));
  const [errorRowIds, setErrorRowIds] = useState<Set<string>>(new Set());
  const createEmptyRef = useRef(createEmpty);

  const load = useCallback((data: T[]) => {
    setRows(toEditRows(data));
    setErrorRowIds(new Set());
  }, []);

  const addRow = useCallback((): string => {
    const id = nextRowId("new");
    const row = { ...createEmptyRef.current(), _rowId: id, _status: "신규" as RowStatus };
    setRows((prev) => [row, ...prev]);
    return id;
  }, []);

  /** 신규 행은 바로 없애고, 그 외는 "삭제" 표시 */
  const markDeleted = useCallback((rowId: string) => {
    setRows((prev) =>
      prev.flatMap((r) => {
        if (r._rowId !== rowId) return [r];
        if (r._status === "신규") return [];
        return [{ ...r, _status: "삭제" as RowStatus }];
      }),
    );
  }, []);

  const onCellValueChanged = useCallback((e: CellValueChangedEvent<EditRow<T>>) => {
    const changed = e.data;
    if (!changed) return;
    setRows((prev) =>
      prev.map((r) =>
        r._rowId === changed._rowId
          ? { ...changed, _status: r._status === "신규" ? "신규" : ("수정" as RowStatus) }
          : r,
      ),
    );
  }, []);

  const hasChanges = useMemo(() => rows.some((r) => r._status !== ""), [rows]);

  return {
    rows,
    setRows,
    load,
    addRow,
    markDeleted,
    onCellValueChanged,
    hasChanges,
    errorRowIds,
    setErrorRowIds,
  };
}

/** 삭제 표시된 행은 편집하지 않는다. keyField 는 신규 행만 편집 */
export function editableFor<T>(keyField?: string) {
  return (p: EditableCallbackParams<EditRow<T>>) => {
    if (!p.data || p.data._status === "삭제") return false;
    if (keyField && p.colDef.field === keyField) return p.data._status === "신규";
    return true;
  };
}

/** 조회 권한만 있는 화면: 모든 컬럼을 편집할 수 없게 한다 (screen-design.md 4장 3번) */
export function readOnlyColumns<T>(
  cols: ColDef<EditRow<T>>[],
  readOnly: boolean,
): ColDef<EditRow<T>>[] {
  return readOnly ? cols.map((c) => ({ ...c, editable: false })) : cols;
}

export function statusColumn<T>(): ColDef<EditRow<T>> {
  return {
    headerName: "상태",
    field: "_status" as ColDef<EditRow<T>>["field"],
    width: 80,
    editable: false,
    sortable: false,
    cellClassRules: {
      "status-new": (p) => p.value === "신규",
      "status-modified": (p) => p.value === "수정",
      "status-deleted": (p) => p.value === "삭제",
    },
  };
}

export function usageFormatter(p: ValueFormatterParams): string {
  return p.value === true ? "사용" : p.value === false ? "미사용" : "";
}

export function dateTimeFormatter(p: ValueFormatterParams): string {
  if (!p.value) return "";
  const d = new Date(p.value as string);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** 사용여부 컬럼: 사용 / 미사용 선택 */
export function usageColumn<T>(): ColDef<EditRow<T>> {
  return {
    headerName: "사용여부",
    field: "useYn" as ColDef<EditRow<T>>["field"],
    width: 110,
    cellEditor: "agSelectCellEditor",
    cellEditorParams: { values: [true, false] },
    // boolean 자동 추론(체크박스 표시)을 끄고 "사용 / 미사용" 글자로 표시한다
    cellDataType: false,
    valueFormatter: usageFormatter,
    editable: editableFor<T>(),
  };
}

export function textColumn<T>(
  headerName: string,
  field: string,
  maxLength: number,
  opts: Partial<ColDef<EditRow<T>>> = {},
): ColDef<EditRow<T>> {
  return {
    headerName,
    field: field as ColDef<EditRow<T>>["field"],
    cellEditor: "agTextCellEditor",
    cellEditorParams: { maxLength },
    editable: editableFor<T>(),
    ...opts,
  };
}

// ---------- 정수 칸 (screen-design.md 6장 7번, R-030) ----------

const DIGITS_RE = /^\d*$/;

/**
 * 정수 칸 편집기: 숫자(0~9)만 들어간다. 소수점·부호(-)·문자는 키 입력과 붙여넣기 모두 막는다.
 * 범위(정렬순서 0 이상 최대 9자리, 롤 레벨 1~9)는 편집기가 자르거나 고치지 않고 저장할 때 검사한다 (D-031).
 * 빈 칸은 null 로 돌려준다.
 */
export class IntegerCellEditor implements ICellEditorComp {
  private input!: HTMLInputElement;
  private lastValid = "";
  private selectAllOnFocus = true;

  init(params: ICellEditorParams): void {
    const input = document.createElement("input");
    input.type = "text";
    input.inputMode = "numeric";
    input.autocomplete = "off";
    input.className = "ag-input-field-input ag-text-field-input";
    input.style.width = "100%";
    input.style.height = "100%";
    input.style.textAlign = "right";

    // 셀에서 키를 눌러 편집을 시작한 경우: 숫자면 그 숫자로 시작, 지우기 키면 빈 칸, 그 밖의 키는 무시
    const key = params.eventKey;
    const original =
      params.value === null || params.value === undefined ? "" : String(params.value);
    let start = DIGITS_RE.test(original) ? original : "";
    if (key === "Backspace" || key === "Delete") {
      start = "";
      this.selectAllOnFocus = false;
    } else if (key && /^\d$/.test(key)) {
      start = key;
      this.selectAllOnFocus = false;
    }
    input.value = start;
    this.lastValid = start;

    // 키 입력·IME·끌어놓기: 숫자가 아닌 글자가 들어가는 입력은 취소한다
    input.addEventListener("beforeinput", (e) => {
      if (e.inputType === "insertFromPaste") return; // 붙여넣기는 아래 paste 에서 처리
      if (e.data !== null && !/^\d*$/.test(e.data)) e.preventDefault();
    });
    // 붙여넣기: 앞뒤 공백을 뺀 내용이 모두 숫자일 때만 넣고, 아니면 넣지 않는다 (값을 고치지 않음)
    input.addEventListener("paste", (e) => {
      e.preventDefault();
      const text = (e.clipboardData?.getData("text") ?? "").trim();
      if (!/^\d+$/.test(text)) return;
      const from = input.selectionStart ?? input.value.length;
      const to = input.selectionEnd ?? input.value.length;
      input.setRangeText(text, from, to, "end");
      this.lastValid = input.value;
    });
    // 그래도 숫자가 아닌 글자가 들어오면(취소할 수 없는 IME 조합 등) 마지막 올바른 값으로 되돌린다
    input.addEventListener("input", () => {
      if (DIGITS_RE.test(input.value)) this.lastValid = input.value;
      else input.value = this.lastValid;
    });
    this.input = input;
  }

  getGui(): HTMLElement {
    return this.input;
  }

  afterGuiAttached(): void {
    this.input.focus();
    if (this.selectAllOnFocus) this.input.select();
    else this.input.setSelectionRange(this.input.value.length, this.input.value.length);
  }

  getValue(): number | null {
    const v = DIGITS_RE.test(this.input.value) ? this.input.value : this.lastValid;
    return v === "" ? null : Number(v);
  }
}

/** 정수 칸 공통 컬럼 (롤 레벨, 모든 grid 의 정렬순서). 숫자만 입력된다 (R-030) */
export function integerColumn<T>(
  headerName: string,
  field: string,
  opts: Partial<ColDef<EditRow<T>>> = {},
): ColDef<EditRow<T>> {
  return {
    headerName,
    field: field as ColDef<EditRow<T>>["field"],
    width: 100,
    cellEditor: IntegerCellEditor,
    cellDataType: "number",
    type: "rightAligned",
    editable: editableFor<T>(),
    ...opts,
  };
}

export function sortOrderColumn<T>(): ColDef<EditRow<T>> {
  return integerColumn<T>("정렬순서", "sortOrd");
}

/** 오류 행 강조용 rowClassRules */
export function errorRowClassRules<T>(errorRowIds: Set<string>) {
  return {
    "row-error": (p: { data?: EditRow<T> }) => !!p.data && errorRowIds.has(p.data._rowId),
    "row-deleted": (p: { data?: EditRow<T> }) => p.data?._status === "삭제",
  };
}

// ---------- 저장 전 검증 ----------

export interface ValidationIssue {
  rowId: string;
  message: string;
}

interface CodeLikeRow {
  sortOrd?: number | null;
  rmk?: string;
}

/**
 * 코드성 행 검증. 규칙과 문구는 서버와 같다(lib/codeRules.ts).
 * @param keyField 키 컬럼(코드/상세코드)
 * @param nameField 이름 컬럼(코드명/상세코드명)
 * @param existingKeys grid 에 보이지 않는 저장된 키. 중복 검사에 포함.
 *   DB 연결 후에는 화면이 모든 키를 알지 못하므로, 보이지 않는 행과의 중복은 서버가 검사해 알려준다.
 */
export function validateCodeRows<T extends CodeLikeRow>(
  rows: EditRow<T>[],
  cfg: {
    keyField: keyof T & string;
    keyLabel: string;
    nameField: keyof T & string;
    nameLabel: string;
    hasSortOrder: boolean;
    existingKeys: Set<string>;
  },
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const active = rows.filter((r) => r._status !== "삭제");

  const keyCount = new Map<string, number>();
  for (const r of active) {
    const k = String(r[cfg.keyField] ?? "").trim();
    if (k) keyCount.set(k, (keyCount.get(k) ?? 0) + 1);
  }

  for (const r of active) {
    if (r._status === "") continue; // 변경하지 않은 행은 이미 저장된 값
    const key = String(r[cfg.keyField] ?? "").trim();
    const duplicated =
      r._status === "신규" && ((keyCount.get(key) ?? 0) > 1 || cfg.existingKeys.has(key));
    const messages = codeFieldIssues(
      { key, name: r[cfg.nameField], sortOrd: r.sortOrd, rmk: r.rmk },
      { keyLabel: cfg.keyLabel, nameLabel: cfg.nameLabel, hasSortOrder: cfg.hasSortOrder },
      duplicated,
    );
    for (const message of messages) issues.push({ rowId: r._rowId, message });
  }
  return issues;
}

// ---------- 저장 API ----------

/** 저장 요청 본문과, 요청 배열의 각 항목이 grid 의 어느 행인지 */
export interface SavePlan<P> {
  payload: { created: P[]; updated: P[]; deleted: Partial<P>[] };
  rowIds: Record<SaveSection, string[]>;
}

/** grid 행을 저장 API 요청 { created, updated, deleted } 로 바꾼다 */
export function buildSavePlan<T, P>(
  rows: EditRow<T>[],
  keyField: keyof T & keyof P & string,
  toPayload: (r: EditRow<T>) => P,
): SavePlan<P> {
  const plan: SavePlan<P> = {
    payload: { created: [], updated: [], deleted: [] },
    rowIds: { created: [], updated: [], deleted: [] },
  };
  for (const r of rows) {
    if (r._status === "신규") {
      plan.payload.created.push(toPayload(r));
      plan.rowIds.created.push(r._rowId);
    } else if (r._status === "수정") {
      plan.payload.updated.push(toPayload(r));
      plan.rowIds.updated.push(r._rowId);
    } else if (r._status === "삭제") {
      plan.payload.deleted.push({ [keyField]: r[keyField] } as unknown as Partial<P>);
      plan.rowIds.deleted.push(r._rowId);
    }
  }
  return plan;
}

/** 서버가 알려준 오류 행(section, index)을 grid 행으로 바꾼다 */
export function issuesFromServer(rowIds: Record<SaveSection, string[]>, errors: unknown[]): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  for (const e of errors as Partial<SaveRowError>[]) {
    const ids = e && e.section ? rowIds[e.section] : undefined;
    const rowId = ids && typeof e.index === "number" ? ids[e.index] : undefined;
    if (rowId && typeof e.message === "string") issues.push({ rowId, message: e.message });
  }
  return issues;
}

/**
 * 저장 성공 후 grid 행: 삭제 행은 없애고, 신규·수정 행은 서버가 돌려준 저장 값(수정일시 포함)으로 바꾼다.
 * 행 순서는 그대로 둔다(목업과 같음).
 */
export function applySaved<T>(rows: EditRow<T>[], saved: T[], keyField: keyof T & string): EditRow<T>[] {
  const byKey = new Map(saved.map((s) => [String(s[keyField]), s]));
  return rows.flatMap((r) => {
    if (r._status === "삭제") return [];
    if (r._status === "") return [r];
    const s = byKey.get(String(r[keyField] ?? "").trim());
    return [{ ...(s ?? stripRow(r)), _rowId: r._rowId, _status: "" as RowStatus }];
  });
}

export const VALIDATION_ERROR_TEXT = "입력 오류가 있어 저장하지 않았습니다. 아래 행을 확인하세요.";

/**
 * 저장 API 오류를 화면 메시지로 바꾼다. 서버가 오류 행을 알려주면 화면 검증과 같은 형식으로 보여준다.
 * 401 은 /login 으로 이동 중이므로 null.
 */
export function saveErrorToMessage<T>(
  e: unknown,
  plan: SavePlan<unknown>,
  api: GridApi<EditRow<T>> | undefined,
  rows: EditRow<T>[],
  keyField: keyof T & string,
  keyLabel: string,
): { message: GridMessage; issues: ValidationIssue[] } | null {
  if (e instanceof ApiError) {
    if (e.status === 401) return null;
    const issues = issuesFromServer(plan.rowIds, e.errors);
    if (issues.length > 0) {
      return {
        message: {
          type: "error",
          text: VALIDATION_ERROR_TEXT,
          details: describeIssues(api, rows, issues, keyField, keyLabel),
        },
        issues,
      };
    }
    return { message: { type: "error", text: e.message }, issues: [] };
  }
  return { message: { type: "error", text: NETWORK_ERROR_MESSAGE }, issues: [] };
}

/** 오류 목록을 "N행(코드: X): 메시지" 형식으로 바꾼다. N 은 grid 에 표시된 순서 */
export function describeIssues<T>(
  api: GridApi<EditRow<T>> | undefined,
  rows: EditRow<T>[],
  issues: ValidationIssue[],
  keyField: keyof T & string,
  keyLabel: string,
): string[] {
  return issues.map((iss) => {
    const node = api?.getRowNode(iss.rowId);
    const idx =
      node?.rowIndex !== undefined && node?.rowIndex !== null
        ? node.rowIndex + 1
        : rows.findIndex((r) => r._rowId === iss.rowId) + 1;
    const row = rows.find((r) => r._rowId === iss.rowId);
    const key = row ? String(row[keyField] ?? "").trim() : "";
    return `${idx}행${key ? `(${keyLabel}: ${key})` : ""}: ${iss.message}`;
  });
}

/** 문자열 앞뒤 공백 제거 */
export function trimText(v: string | null | undefined): string {
  return (v ?? "").trim();
}

/** 조회 API 오류를 화면 메시지로 바꾼다. 401 은 /login 으로 이동 중이므로 null */
export function loadErrorToMessage(e: unknown): GridMessage | null {
  if (e instanceof ApiError) return e.status === 401 ? null : { type: "error", text: e.message };
  return { type: "error", text: NETWORK_ERROR_MESSAGE };
}
