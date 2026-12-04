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

/** 정렬순서: 0 이상, 최대 9자리 정수 (R-030, D-033) */
export const SORT_ORDER_MAX = 999_999_999;
export const SORT_ORDER_MESSAGE = "정렬순서는 0 이상의 정수(최대 9자리)로 입력해야 합니다.";

export function isValidSortOrder(v: unknown): boolean {
  if (v === null || v === undefined || v === "") return false;
  const n = Number(v);
  return Number.isInteger(n) && n >= 0 && n <= SORT_ORDER_MAX;
}

interface CodeLikeRow {
  sortOrd?: number | null;
  rmk?: string;
}

function isBlank(v: unknown): boolean {
  return v === null || v === undefined || String(v).trim() === "";
}

/**
 * 코드성 행 검증.
 * @param keyField 키 컬럼(코드/상세코드)
 * @param nameField 이름 컬럼(코드명/상세코드명)
 * @param existingKeys grid 에 보이지 않는 저장된 키 (검색 조건으로 걸러진 행). 중복 검사에 포함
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
    const name = r[cfg.nameField];

    if (isBlank(key)) {
      issues.push({ rowId: r._rowId, message: `${cfg.keyLabel}는 필수입니다.` });
    } else {
      if (key.length > 50)
        issues.push({ rowId: r._rowId, message: `${cfg.keyLabel}는 최대 50자입니다.` });
      if (r._status === "신규" && ((keyCount.get(key) ?? 0) > 1 || cfg.existingKeys.has(key)))
        issues.push({ rowId: r._rowId, message: `${cfg.keyLabel} "${key}"가 중복됩니다.` });
    }

    if (isBlank(name)) {
      issues.push({ rowId: r._rowId, message: `${cfg.nameLabel}은 필수입니다.` });
    } else if (String(name).length > 100) {
      issues.push({ rowId: r._rowId, message: `${cfg.nameLabel}은 최대 100자입니다.` });
    }

    if (cfg.hasSortOrder && !isValidSortOrder(r.sortOrd)) {
      issues.push({ rowId: r._rowId, message: SORT_ORDER_MESSAGE });
    }

    if (r.rmk && r.rmk.length > 500) {
      issues.push({ rowId: r._rowId, message: "비고는 최대 500자입니다." });
    }
  }
  return issues;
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
