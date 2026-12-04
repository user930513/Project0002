"use client";

import { AgGridReact } from "ag-grid-react";
import type { ColDef, SelectionChangedEvent } from "ag-grid-community";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useUnsavedChangesGuard } from "@/components/AppShell";
import GridSection from "@/components/GridSection";
import PageTitle from "@/components/PageTitle";
import styles from "@/components/GridPage.module.css";
import {
  type EditRow,
  type GridMessage,
  type ValidationIssue,
  describeIssues,
  editableFor,
  errorRowClassRules,
  getRowIdOf,
  gridLocaleText,
  gridTheme,
  readOnlyColumns,
  sortOrderColumn,
  statusColumn,
  stripRow,
  textColumn,
  trimText,
  useEditableRows,
  usageColumn,
  validateCodeRows,
} from "@/lib/editableGrid";
import { useMockStore } from "@/lib/MockStore";
import { useScreenPermission } from "@/lib/permission";
import type { CdDtl, CdMst } from "@/lib/types";

type MstRow = EditRow<CdMst>;
type DtlRow = EditRow<CdDtl>;

const UNSAVED_MOVE_CONFIRM = "저장하지 않은 변경 사항이 있습니다. 이동할까요?";
const UNSAVED_SEARCH_CONFIRM = "저장하지 않은 변경 사항이 있습니다. 다시 조회할까요?";
const CD_VAL_MAX_LENGTH = 100;
const CD_HAS_DTL = "상세코드가 남아 있는 코드는 삭제할 수 없습니다. 상세코드를 먼저 삭제하세요.";

function emptyMst(): CdMst {
  return { cd: "", cdNm: "", sortOrd: 0, useYn: true, rmk: "", regDt: "", updDt: "" };
}

function emptyDtl(): CdDtl {
  return {
    cd: "",
    dtlCd: "",
    dtlCdNm: "",
    cdVal: "",
    sortOrd: 0,
    useYn: true,
    rmk: "",
    regDt: "",
    updDt: "",
  };
}

function filterMst(data: CdMst[], keyword: string): CdMst[] {
  const kw = keyword.trim().toLowerCase();
  if (!kw) return data;
  return data.filter((m) => m.cd.toLowerCase().includes(kw) || m.cdNm.toLowerCase().includes(kw));
}

const defaultColDef: ColDef = { resizable: true, sortable: true, suppressMovable: true };
const rowSelection = { mode: "singleRow", checkboxes: false, enableClickSelection: true } as const;

/**
 * SCR-005 코드 관리 (2-grid, 마스터-디테일: cd_mst - cd_dtl)
 * 저장 권한이 없으면 [행 추가]·[행 삭제]·[저장]을 숨기고 편집할 수 없다 (screen-design.md 4장)
 */
export default function CodesPage() {
  const { cdMst, setCdMst, cdDtl, setCdDtl } = useMockStore();
  const readOnly = !useScreenPermission().save;
  const masterRef = useRef<AgGridReact<MstRow>>(null);
  const detailRef = useRef<AgGridReact<DtlRow>>(null);

  const [keyword, setKeyword] = useState("");
  const [masterMessage, setMasterMessage] = useState<GridMessage | null>(null);
  const [detailMessage, setDetailMessage] = useState<GridMessage | null>(null);
  const [selectedRowId, setSelectedRowId] = useState<string | null>(null);

  const master = useEditableRows<CdMst>(emptyMst, () => cdMst);
  const detail = useEditableRows<CdDtl>(emptyDtl);
  useUnsavedChangesGuard(master.hasChanges || detail.hasChanges);

  const selectedMst = master.rows.find((r) => r._rowId === selectedRowId) ?? null;
  const detailAddBlockedReason = !selectedMst
    ? "코드를 먼저 선택하세요."
    : selectedMst._status === "신규"
      ? "선택한 코드를 먼저 저장하세요."
      : null;

  // ---------- 컬럼 ----------
  const masterColumns = useMemo<ColDef<MstRow>[]>(
    () =>
      readOnlyColumns<CdMst>(
        [
          statusColumn<CdMst>(),
          textColumn<CdMst>("코드", "cd", 50, {
            width: 180,
            editable: editableFor<CdMst>("cd"),
          }),
          textColumn<CdMst>("코드명", "cdNm", 100, { flex: 1, minWidth: 180 }),
          sortOrderColumn<CdMst>(),
          usageColumn<CdMst>(),
          textColumn<CdMst>("비고", "rmk", 500, { flex: 1.5, minWidth: 200 }),
        ],
        readOnly,
      ),
    [readOnly],
  );

  const detailColumns = useMemo<ColDef<DtlRow>[]>(
    () =>
      readOnlyColumns<CdDtl>(
        [
          statusColumn<CdDtl>(),
          textColumn<CdDtl>("상세코드", "dtlCd", 50, {
            width: 180,
            editable: editableFor<CdDtl>("dtlCd"),
          }),
          textColumn<CdDtl>("상세코드명", "dtlCdNm", 100, { flex: 1, minWidth: 180 }),
          // 코드값: 선택, 최대 100자. 시스템 설정값 등에 쓴다 (D-032)
          textColumn<CdDtl>("코드값", "cdVal", CD_VAL_MAX_LENGTH, { width: 140 }),
          sortOrderColumn<CdDtl>(),
          usageColumn<CdDtl>(),
          textColumn<CdDtl>("비고", "rmk", 500, { flex: 1.5, minWidth: 200 }),
        ],
        readOnly,
      ),
    [readOnly],
  );

  const masterRowClassRules = useMemo(
    () => errorRowClassRules<CdMst>(master.errorRowIds),
    [master.errorRowIds],
  );
  const detailRowClassRules = useMemo(
    () => errorRowClassRules<CdDtl>(detail.errorRowIds),
    [detail.errorRowIds],
  );
  useEffect(() => {
    masterRef.current?.api?.redrawRows();
  }, [masterRowClassRules]);
  useEffect(() => {
    detailRef.current?.api?.redrawRows();
  }, [detailRowClassRules]);

  const loadDetailsFor = useCallback(
    (m: MstRow | null) => {
      if (!m || m._status === "신규") {
        detail.load([]);
      } else {
        detail.load(cdDtl.filter((d) => d.cd === m.cd));
      }
      setDetailMessage(null);
    },
    [detail, cdDtl],
  );

  // ---------- 위 grid 선택 ----------
  const handleMasterSelectionChanged = useCallback(
    (e: SelectionChangedEvent<MstRow>) => {
      // 아래의 "선택 되돌리기"로 생긴 이벤트는 무시
      if (e.source === "api") return;
      const selected = e.api.getSelectedRows()[0] ?? null;
      const nextId = selected?._rowId ?? null;
      if (nextId === selectedRowId) return;

      if (detail.hasChanges && !window.confirm(UNSAVED_MOVE_CONFIRM)) {
        // 이동 취소: 이전 선택으로 되돌린다
        if (selectedRowId) e.api.getRowNode(selectedRowId)?.setSelected(true, true, "api");
        else e.api.deselectAll("all", "api");
        return;
      }
      setSelectedRowId(nextId);
      loadDetailsFor(selected);
    },
    [detail.hasChanges, selectedRowId, loadDetailsFor],
  );

  // ---------- 조회 ----------
  const handleSearch = useCallback(() => {
    if ((master.hasChanges || detail.hasChanges) && !window.confirm(UNSAVED_SEARCH_CONFIRM)) {
      return;
    }
    master.load(filterMst(cdMst, keyword));
    detail.load([]);
    setSelectedRowId(null);
    setMasterMessage(null);
    setDetailMessage(null);
  }, [master, detail, cdMst, keyword]);

  // ---------- 위 grid 행 추가·삭제·저장 ----------
  const handleMasterAdd = useCallback(() => {
    master.addRow();
    setMasterMessage(null);
    master.setErrorRowIds(new Set());
    setTimeout(() => masterRef.current?.api?.ensureIndexVisible(0, "top"), 0);
  }, [master]);

  const handleMasterDelete = useCallback(() => {
    const selected = masterRef.current?.api?.getSelectedRows()[0];
    if (!selected) {
      setMasterMessage({ type: "error", text: "삭제할 행을 선택하세요." });
      return;
    }
    if (selected._status !== "신규" && cdDtl.some((d) => d.cd === selected.cd)) {
      setMasterMessage({ type: "error", text: CD_HAS_DTL });
      return;
    }
    master.markDeleted(selected._rowId);
    if (selected._status === "신규" && selected._rowId === selectedRowId) {
      setSelectedRowId(null);
      detail.load([]);
    }
    setMasterMessage(null);
    master.setErrorRowIds(new Set());
  }, [master, detail, cdDtl, selectedRowId]);

  const handleMasterSave = useCallback(() => {
    const api = masterRef.current?.api;
    const rows = master.rows;
    if (!master.hasChanges) {
      setMasterMessage({ type: "info", text: "저장할 변경 사항이 없습니다." });
      return;
    }
    // 검색 조건 때문에 grid 에 보이지 않는 저장된 코드도 중복 검사에 넣는다
    const savedInGrid = new Set(rows.filter((r) => r._status !== "신규").map((r) => r.cd));
    const existingKeys = new Set(cdMst.map((m) => m.cd).filter((k) => !savedInGrid.has(k)));
    const issues: ValidationIssue[] = validateCodeRows(rows, {
      keyField: "cd",
      keyLabel: "코드",
      nameField: "cdNm",
      nameLabel: "코드명",
      hasSortOrder: true,
      existingKeys,
    });
    for (const r of rows) {
      if (r._status === "삭제" && cdDtl.some((d) => d.cd === r.cd)) {
        issues.push({ rowId: r._rowId, message: CD_HAS_DTL });
      }
    }
    if (issues.length > 0) {
      master.setErrorRowIds(new Set(issues.map((i) => i.rowId)));
      setMasterMessage({
        type: "error",
        text: "입력 오류가 있어 저장하지 않았습니다. 아래 행을 확인하세요.",
        details: describeIssues(api, rows, issues, "cd", "코드"),
      });
      return;
    }

    const now = new Date().toISOString();
    let added = 0;
    let modified = 0;
    let deleted = 0;
    const deletedKeys = new Set<string>();
    const modifiedByKey = new Map<string, CdMst>();
    const newMst: CdMst[] = [];
    const nextRows: MstRow[] = [];
    let selectedDeleted = false;

    for (const r of rows) {
      if (r._status === "삭제") {
        deletedKeys.add(r.cd);
        deleted += 1;
        if (r._rowId === selectedRowId) selectedDeleted = true;
        continue;
      }
      if (r._status === "") {
        nextRows.push(r);
        continue;
      }
      const clean: CdMst = {
        ...stripRow(r),
        cd: trimText(r.cd),
        cdNm: trimText(r.cdNm),
        rmk: r.rmk ?? "",
        updDt: now,
        regDt: r._status === "신규" ? now : r.regDt,
      };
      if (r._status === "신규") {
        newMst.push(clean);
        added += 1;
      } else {
        modifiedByKey.set(clean.cd, clean);
        modified += 1;
      }
      nextRows.push({ ...clean, _rowId: r._rowId, _status: "" });
    }

    setCdMst([
      ...cdMst.filter((m) => !deletedKeys.has(m.cd)).map((m) => modifiedByKey.get(m.cd) ?? m),
      ...newMst,
    ]);
    master.setRows(nextRows);
    master.setErrorRowIds(new Set());
    if (selectedDeleted) {
      setSelectedRowId(null);
      detail.load([]);
      setDetailMessage(null);
    }
    setMasterMessage({
      type: "info",
      text: `저장했습니다. (신규 ${added}건, 수정 ${modified}건, 삭제 ${deleted}건)`,
    });
  }, [master, detail, cdMst, cdDtl, setCdMst, selectedRowId]);

  // ---------- 아래 grid 행 추가·삭제·저장 ----------
  const handleDetailAdd = useCallback(() => {
    if (detailAddBlockedReason) {
      setDetailMessage({ type: "error", text: detailAddBlockedReason });
      return;
    }
    detail.addRow();
    setDetailMessage(null);
    detail.setErrorRowIds(new Set());
    setTimeout(() => detailRef.current?.api?.ensureIndexVisible(0, "top"), 0);
  }, [detail, detailAddBlockedReason]);

  const handleDetailDelete = useCallback(() => {
    const selected = detailRef.current?.api?.getSelectedRows()[0];
    if (!selected) {
      setDetailMessage({ type: "error", text: "삭제할 행을 선택하세요." });
      return;
    }
    detail.markDeleted(selected._rowId);
    setDetailMessage(null);
    detail.setErrorRowIds(new Set());
  }, [detail]);

  const handleDetailSave = useCallback(() => {
    const api = detailRef.current?.api;
    const rows = detail.rows;
    if (!detail.hasChanges) {
      setDetailMessage({ type: "info", text: "저장할 변경 사항이 없습니다." });
      return;
    }
    if (!selectedMst || selectedMst._status === "신규") {
      setDetailMessage({ type: "error", text: "저장된 코드를 선택하세요." });
      return;
    }
    const cd = selectedMst.cd;
    const savedInGrid = new Set(rows.filter((r) => r._status !== "신규").map((r) => r.dtlCd));
    const existingKeys = new Set(
      cdDtl
        .filter((d) => d.cd === cd)
        .map((d) => d.dtlCd)
        .filter((k) => !savedInGrid.has(k)),
    );
    const issues = validateCodeRows(rows, {
      keyField: "dtlCd",
      keyLabel: "상세코드",
      nameField: "dtlCdNm",
      nameLabel: "상세코드명",
      hasSortOrder: true,
      existingKeys,
    });
    for (const r of rows) {
      if (r._status !== "삭제" && r._status !== "" && (r.cdVal ?? "").length > CD_VAL_MAX_LENGTH) {
        issues.push({ rowId: r._rowId, message: `코드값은 최대 ${CD_VAL_MAX_LENGTH}자입니다.` });
      }
    }
    if (issues.length > 0) {
      detail.setErrorRowIds(new Set(issues.map((i) => i.rowId)));
      setDetailMessage({
        type: "error",
        text: "입력 오류가 있어 저장하지 않았습니다. 아래 행을 확인하세요.",
        details: describeIssues(api, rows, issues, "dtlCd", "상세코드"),
      });
      return;
    }

    const now = new Date().toISOString();
    let added = 0;
    let modified = 0;
    let deleted = 0;
    const deletedKeys = new Set<string>();
    const modifiedByKey = new Map<string, CdDtl>();
    const newDtl: CdDtl[] = [];
    const nextRows: DtlRow[] = [];

    for (const r of rows) {
      if (r._status === "삭제") {
        deletedKeys.add(r.dtlCd);
        deleted += 1;
        continue;
      }
      if (r._status === "") {
        nextRows.push(r);
        continue;
      }
      const clean: CdDtl = {
        ...stripRow(r),
        cd,
        dtlCd: trimText(r.dtlCd),
        dtlCdNm: trimText(r.dtlCdNm),
        cdVal: r.cdVal ?? "",
        rmk: r.rmk ?? "",
        updDt: now,
        regDt: r._status === "신규" ? now : r.regDt,
      };
      if (r._status === "신규") {
        newDtl.push(clean);
        added += 1;
      } else {
        modifiedByKey.set(clean.dtlCd, clean);
        modified += 1;
      }
      nextRows.push({ ...clean, _rowId: r._rowId, _status: "" });
    }

    setCdDtl([
      ...cdDtl
        .filter((d) => !(d.cd === cd && deletedKeys.has(d.dtlCd)))
        .map((d) => (d.cd === cd ? (modifiedByKey.get(d.dtlCd) ?? d) : d)),
      ...newDtl,
    ]);
    detail.setRows(nextRows);
    detail.setErrorRowIds(new Set());
    setDetailMessage({
      type: "info",
      text: `저장했습니다. (신규 ${added}건, 수정 ${modified}건, 삭제 ${deleted}건)`,
    });
  }, [detail, selectedMst, cdDtl, setCdDtl]);

  return (
    <>
      <PageTitle>코드 관리</PageTitle>
      <form
        className={styles.searchBar}
        onSubmit={(e) => {
          e.preventDefault();
          handleSearch();
        }}
      >
        <label className={styles.searchLabel} htmlFor="keyword">
          코드/코드명
        </label>
        <input
          id="keyword"
          className={styles.searchInput}
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
        />
        <span className={styles.spacer} />
        <button type="submit" className={styles.primaryButton}>
          조회
        </button>
      </form>

      <GridSection
        title="코드"
        readOnly={readOnly}
        onAdd={handleMasterAdd}
        onDelete={handleMasterDelete}
        onSave={handleMasterSave}
        message={masterMessage}
        gridClassName={styles.gridMaster}
      >
        <AgGridReact<MstRow>
          ref={masterRef}
          theme={gridTheme}
          localeText={gridLocaleText}
          rowData={master.rows}
          columnDefs={masterColumns}
          defaultColDef={defaultColDef}
          getRowId={getRowIdOf}
          rowSelection={rowSelection}
          rowClassRules={masterRowClassRules}
          animateRows={false}
          stopEditingWhenCellsLoseFocus
          onCellValueChanged={master.onCellValueChanged}
          onSelectionChanged={handleMasterSelectionChanged}
        />
      </GridSection>

      <GridSection
        title={`상세코드 : ${selectedMst ? selectedMst.cdNm || "(코드명 없음)" : "선택한 코드 없음"}`}
        hint={readOnly ? undefined : (detailAddBlockedReason ?? undefined)}
        readOnly={readOnly}
        addDisabled={!!detailAddBlockedReason}
        onAdd={handleDetailAdd}
        onDelete={handleDetailDelete}
        onSave={handleDetailSave}
        message={detailMessage}
        gridClassName={styles.gridDetail}
      >
        <AgGridReact<DtlRow>
          ref={detailRef}
          theme={gridTheme}
          localeText={gridLocaleText}
          rowData={detail.rows}
          columnDefs={detailColumns}
          defaultColDef={defaultColDef}
          getRowId={getRowIdOf}
          rowSelection={rowSelection}
          rowClassRules={detailRowClassRules}
          animateRows={false}
          stopEditingWhenCellsLoseFocus
          onCellValueChanged={detail.onCellValueChanged}
        />
      </GridSection>
    </>
  );
}
