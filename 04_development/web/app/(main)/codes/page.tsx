"use client";

import { AgGridReact } from "ag-grid-react";
import type { ColDef, SelectionChangedEvent } from "ag-grid-community";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useScreenPermission, useUnsavedChangesGuard } from "@/components/AppShell";
import GridSection from "@/components/GridSection";
import PageTitle from "@/components/PageTitle";
import styles from "@/components/GridPage.module.css";
import { apiRequest } from "@/lib/api";
import { CD_HAS_DTL, CD_VAL_MAX_LENGTH, CD_VAL_TOO_LONG } from "@/lib/codeRules";
import {
  type EditRow,
  type GridMessage,
  type ValidationIssue,
  VALIDATION_ERROR_TEXT,
  applySaved,
  buildSavePlan,
  describeIssues,
  editableFor,
  errorRowClassRules,
  getRowIdOf,
  gridLocaleText,
  gridTheme,
  loadErrorToMessage,
  readOnlyColumns,
  saveErrorToMessage,
  sortOrderColumn,
  statusColumn,
  textColumn,
  trimText,
  useEditableRows,
  usageColumn,
  validateCodeRows,
} from "@/lib/editableGrid";
import type { CdDtl, CdMst, CdMstWithCount, SaveResult } from "@/lib/types";

type MstRow = EditRow<CdMst>;
type DtlRow = EditRow<CdDtl>;

const UNSAVED_MOVE_CONFIRM = "저장하지 않은 변경 사항이 있습니다. 이동할까요?";
const UNSAVED_SEARCH_CONFIRM = "저장하지 않은 변경 사항이 있습니다. 다시 조회할까요?";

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

/** GET /api/codes: 코드 목록과 코드별 저장된 상세코드 수 */
async function fetchMst(keyword: string): Promise<{ mst: CdMst[]; counts: Map<string, number> }> {
  const res = await apiRequest<{ items: CdMstWithCount[] }>(`/api/codes?${new URLSearchParams({ keyword })}`);
  const counts = new Map<string, number>();
  const mst = res.items.map(({ dtlCount, ...m }) => {
    counts.set(m.cd, dtlCount);
    return m;
  });
  return { mst, counts };
}

function detailsUrl(cd: string): string {
  return `/api/codes/${encodeURIComponent(cd)}/details`;
}

const defaultColDef: ColDef = { resizable: true, sortable: true, suppressMovable: true };
const rowSelection = { mode: "singleRow", checkboxes: false, enableClickSelection: true } as const;

/**
 * SCR-005 코드 관리 (2-grid, 마스터-디테일: cd_mst - cd_dtl)
 * 저장 권한이 없으면 [행 추가]·[행 삭제]·[저장]을 숨기고 편집할 수 없다 (screen-design.md 4장)
 */
export default function CodesPage() {
  const readOnly = !useScreenPermission().save;
  const masterRef = useRef<AgGridReact<MstRow>>(null);
  const detailRef = useRef<AgGridReact<DtlRow>>(null);

  const [keyword, setKeyword] = useState("");
  const [masterMessage, setMasterMessage] = useState<GridMessage | null>(null);
  const [detailMessage, setDetailMessage] = useState<GridMessage | null>(null);
  const [selectedRowId, setSelectedRowId] = useState<string | null>(null);

  /** 코드별 저장된 상세코드 수. 상세코드가 있는 코드 삭제를 막는 데 쓴다 (서버도 다시 검사) */
  const [dtlCounts, setDtlCounts] = useState<Map<string, number>>(new Map());
  const masterSavingRef = useRef(false);
  const detailSavingRef = useRef(false);
  /** 상세코드 조회 순번. 늦게 도착한 이전 코드의 응답은 버린다 */
  const detailLoadSeq = useRef(0);

  const master = useEditableRows<CdMst>(emptyMst);
  const detail = useEditableRows<CdDtl>(emptyDtl);
  useUnsavedChangesGuard(master.hasChanges || detail.hasChanges);
  const loadMaster = master.load;

  // 화면에 들어올 때마다 전체 코드를 DB 에서 조회한다 (D-021: 다른 화면에 다녀오면 화면이 새로 그려진다).
  // ref 는 개발 모드(StrictMode)에서 effect 가 두 번 실행되어 두 번 조회하는 것을 막는다.
  const initialLoadRef = useRef(false);
  useEffect(() => {
    if (initialLoadRef.current) return;
    initialLoadRef.current = true;
    fetchMst("")
      .then(({ mst, counts }) => {
        loadMaster(mst);
        setDtlCounts(counts);
      })
      .catch((e) => setMasterMessage(loadErrorToMessage(e)));
  }, [loadMaster]);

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
    async (m: MstRow | null) => {
      const seq = ++detailLoadSeq.current;
      detail.load([]);
      setDetailMessage(null);
      if (!m || m._status === "신규") return;
      try {
        const res = await apiRequest<{ items: CdDtl[] }>(detailsUrl(m.cd));
        if (seq === detailLoadSeq.current) detail.load(res.items);
      } catch (e) {
        if (seq === detailLoadSeq.current) setDetailMessage(loadErrorToMessage(e));
      }
    },
    [detail],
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
      void loadDetailsFor(selected);
    },
    [detail.hasChanges, selectedRowId, loadDetailsFor],
  );

  // ---------- 조회 ----------
  const handleSearch = useCallback(async () => {
    if ((master.hasChanges || detail.hasChanges) && !window.confirm(UNSAVED_SEARCH_CONFIRM)) {
      return;
    }
    try {
      const { mst, counts } = await fetchMst(keyword);
      detailLoadSeq.current += 1; // 조회 전에 요청한 상세코드 응답은 버린다
      master.load(mst);
      setDtlCounts(counts);
      detail.load([]);
      setSelectedRowId(null);
      setMasterMessage(null);
      setDetailMessage(null);
    } catch (e) {
      setMasterMessage(loadErrorToMessage(e));
    }
  }, [master, detail, keyword]);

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
    if (selected._status !== "신규" && (dtlCounts.get(selected.cd) ?? 0) > 0) {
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
  }, [master, detail, dtlCounts, selectedRowId]);

  const handleMasterSave = useCallback(async () => {
    const api = masterRef.current?.api;
    const rows = master.rows;
    if (masterSavingRef.current) return;
    if (!master.hasChanges) {
      setMasterMessage({ type: "info", text: "저장할 변경 사항이 없습니다." });
      return;
    }
    // 검색 조건 때문에 grid 에 보이지 않는 코드와의 중복은 서버가 검사한다
    const issues: ValidationIssue[] = validateCodeRows(rows, {
      keyField: "cd",
      keyLabel: "코드",
      nameField: "cdNm",
      nameLabel: "코드명",
      hasSortOrder: true,
      existingKeys: new Set(),
    });
    for (const r of rows) {
      if (r._status === "삭제" && (dtlCounts.get(r.cd) ?? 0) > 0) {
        issues.push({ rowId: r._rowId, message: CD_HAS_DTL });
      }
    }
    if (issues.length > 0) {
      master.setErrorRowIds(new Set(issues.map((i) => i.rowId)));
      setMasterMessage({
        type: "error",
        text: VALIDATION_ERROR_TEXT,
        details: describeIssues(api, rows, issues, "cd", "코드"),
      });
      return;
    }

    const plan = buildSavePlan(rows, "cd", (r) => ({
      cd: trimText(r.cd),
      cdNm: trimText(r.cdNm),
      sortOrd: r.sortOrd,
      useYn: r.useYn,
      rmk: r.rmk ?? "",
    }));
    const selectedDeleted = rows.some((r) => r._status === "삭제" && r._rowId === selectedRowId);
    masterSavingRef.current = true;
    try {
      const res = await apiRequest<SaveResult<CdMst>>("/api/codes/save", {
        method: "POST",
        body: plan.payload,
      });
      master.setRows(applySaved(rows, res.saved, "cd"));
      master.setErrorRowIds(new Set());
      setDtlCounts((prev) => {
        const next = new Map(prev);
        for (const d of plan.payload.deleted) if (d.cd) next.delete(d.cd);
        for (const c of plan.payload.created) next.set(c.cd, 0);
        return next;
      });
      if (selectedDeleted) {
        setSelectedRowId(null);
        detailLoadSeq.current += 1;
        detail.load([]);
        setDetailMessage(null);
      }
      const { created, updated, deleted } = res.counts;
      setMasterMessage({
        type: "info",
        text: `저장했습니다. (신규 ${created}건, 수정 ${updated}건, 삭제 ${deleted}건)`,
      });
    } catch (e) {
      const err = saveErrorToMessage(e, plan, api, rows, "cd", "코드");
      if (err) {
        master.setErrorRowIds(new Set(err.issues.map((i) => i.rowId)));
        setMasterMessage(err.message);
      }
    } finally {
      masterSavingRef.current = false;
    }
  }, [master, detail, dtlCounts, selectedRowId]);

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

  const handleDetailSave = useCallback(async () => {
    const api = detailRef.current?.api;
    const rows = detail.rows;
    if (detailSavingRef.current) return;
    if (!detail.hasChanges) {
      setDetailMessage({ type: "info", text: "저장할 변경 사항이 없습니다." });
      return;
    }
    if (!selectedMst || selectedMst._status === "신규") {
      setDetailMessage({ type: "error", text: "저장된 코드를 선택하세요." });
      return;
    }
    const cd = selectedMst.cd;
    // 아래 grid 는 고른 코드의 상세코드를 모두 보여주므로 grid 안에서 중복을 검사한다 (서버도 다시 검사)
    const issues = validateCodeRows(rows, {
      keyField: "dtlCd",
      keyLabel: "상세코드",
      nameField: "dtlCdNm",
      nameLabel: "상세코드명",
      hasSortOrder: true,
      existingKeys: new Set(),
    });
    for (const r of rows) {
      if (r._status !== "삭제" && r._status !== "" && (r.cdVal ?? "").length > CD_VAL_MAX_LENGTH) {
        issues.push({ rowId: r._rowId, message: CD_VAL_TOO_LONG });
      }
    }
    if (issues.length > 0) {
      detail.setErrorRowIds(new Set(issues.map((i) => i.rowId)));
      setDetailMessage({
        type: "error",
        text: VALIDATION_ERROR_TEXT,
        details: describeIssues(api, rows, issues, "dtlCd", "상세코드"),
      });
      return;
    }

    const plan = buildSavePlan(rows, "dtlCd", (r) => ({
      dtlCd: trimText(r.dtlCd),
      dtlCdNm: trimText(r.dtlCdNm),
      cdVal: r.cdVal ?? "",
      sortOrd: r.sortOrd,
      useYn: r.useYn,
      rmk: r.rmk ?? "",
    }));
    detailSavingRef.current = true;
    try {
      const res = await apiRequest<SaveResult<CdDtl>>(`${detailsUrl(cd)}/save`, {
        method: "POST",
        body: plan.payload,
      });
      const nextRows = applySaved(rows, res.saved, "dtlCd");
      detail.setRows(nextRows);
      detail.setErrorRowIds(new Set());
      setDtlCounts((prev) => new Map(prev).set(cd, nextRows.length));
      const { created, updated, deleted } = res.counts;
      setDetailMessage({
        type: "info",
        text: `저장했습니다. (신규 ${created}건, 수정 ${updated}건, 삭제 ${deleted}건)`,
      });
    } catch (e) {
      const err = saveErrorToMessage(e, plan, api, rows, "dtlCd", "상세코드");
      if (err) {
        detail.setErrorRowIds(new Set(err.issues.map((i) => i.rowId)));
        setDetailMessage(err.message);
      }
    } finally {
      detailSavingRef.current = false;
    }
  }, [detail, selectedMst]);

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
