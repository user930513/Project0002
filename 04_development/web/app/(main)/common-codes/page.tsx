"use client";

import { AgGridReact } from "ag-grid-react";
import type { ColDef } from "ag-grid-community";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useUnsavedChangesGuard } from "@/components/AppShell";
import GridSection from "@/components/GridSection";
import PageTitle from "@/components/PageTitle";
import styles from "@/components/GridPage.module.css";
import { apiRequest } from "@/lib/api";
import {
  type EditRow,
  type GridMessage,
  VALIDATION_ERROR_TEXT,
  applySaved,
  buildSavePlan,
  dateTimeFormatter,
  describeIssues,
  editableFor,
  errorRowClassRules,
  getRowIdOf,
  gridLocaleText,
  gridTheme,
  loadErrorToMessage,
  saveErrorToMessage,
  sortOrderColumn,
  statusColumn,
  textColumn,
  trimText,
  useEditableRows,
  usageColumn,
  validateCodeRows,
} from "@/lib/editableGrid";
import type { CommonCode, SaveResult } from "@/lib/types";

type Row = EditRow<CommonCode>;
type UseFilter = "ALL" | "Y" | "N";

function emptyCommonCode(): CommonCode {
  return { code: "", codeName: "", sortOrder: 0, useYn: true, remark: "", createdAt: "", updatedAt: "" };
}

/** GET /api/common-codes: 코드/코드명 검색어, 사용여부로 조회 */
async function fetchCodes(keyword: string, useFilter: UseFilter): Promise<CommonCode[]> {
  const qs = new URLSearchParams({ keyword, useYn: useFilter === "ALL" ? "" : useFilter });
  const res = await apiRequest<{ items: CommonCode[] }>(`/api/common-codes?${qs}`);
  return res.items;
}

/** SCR-004 공통코드 관리 (1-grid) */
export default function CommonCodesPage() {
  const gridRef = useRef<AgGridReact<Row>>(null);
  const [keyword, setKeyword] = useState("");
  const [useFilter, setUseFilter] = useState<UseFilter>("ALL");
  const [message, setMessage] = useState<GridMessage | null>(null);

  const savingRef = useRef(false);

  const grid = useEditableRows<CommonCode>(emptyCommonCode);
  const { rows, setRows, errorRowIds, setErrorRowIds, load } = grid;
  useUnsavedChangesGuard(grid.hasChanges);

  // 처음 들어오면 전체를 조회한다. 다른 화면에 다녀오면(Next.js Activity 로 화면 상태가 남음)
  // 목업처럼 보던 내용을 그대로 두고 다시 조회하지 않는다. 최신 내용은 [조회]로 본다.
  const initialLoadRef = useRef(false);
  useEffect(() => {
    if (initialLoadRef.current) return;
    initialLoadRef.current = true;
    fetchCodes("", "ALL")
      .then(load)
      .catch((e) => setMessage(loadErrorToMessage(e)));
  }, [load]);

  const columnDefs = useMemo<ColDef<Row>[]>(
    () => [
      statusColumn<CommonCode>(),
      textColumn<CommonCode>("코드", "code", 50, {
        width: 160,
        editable: editableFor<CommonCode>("code"),
      }),
      textColumn<CommonCode>("코드명", "codeName", 100, { flex: 1, minWidth: 160 }),
      sortOrderColumn<CommonCode>(),
      usageColumn<CommonCode>(),
      textColumn<CommonCode>("비고", "remark", 500, { flex: 1.5, minWidth: 200 }),
      {
        headerName: "수정일시",
        field: "updatedAt",
        width: 150,
        editable: false,
        valueFormatter: dateTimeFormatter,
      },
    ],
    [],
  );

  const rowClassRules = useMemo(() => errorRowClassRules<CommonCode>(errorRowIds), [errorRowIds]);
  useEffect(() => {
    gridRef.current?.api?.redrawRows();
  }, [rowClassRules]);

  const handleSearch = useCallback(async () => {
    if (grid.hasChanges && !window.confirm("저장하지 않은 변경 사항이 있습니다. 다시 조회할까요?")) {
      return;
    }
    try {
      grid.load(await fetchCodes(keyword, useFilter));
      setMessage(null);
    } catch (e) {
      setMessage(loadErrorToMessage(e));
    }
  }, [grid, keyword, useFilter]);

  const handleAdd = useCallback(() => {
    grid.addRow();
    setMessage(null);
    setErrorRowIds(new Set());
    setTimeout(() => gridRef.current?.api?.ensureIndexVisible(0, "top"), 0);
  }, [grid, setErrorRowIds]);

  const handleDelete = useCallback(() => {
    const selected = gridRef.current?.api?.getSelectedRows()[0];
    if (!selected) {
      setMessage({ type: "error", text: "삭제할 행을 선택하세요." });
      return;
    }
    grid.markDeleted(selected._rowId);
    setMessage(null);
    setErrorRowIds(new Set());
  }, [grid, setErrorRowIds]);

  const handleSave = useCallback(async () => {
    const api = gridRef.current?.api;
    if (savingRef.current) return;
    if (!grid.hasChanges) {
      setMessage({ type: "info", text: "저장할 변경 사항이 없습니다." });
      return;
    }

    // grid 안의 값 검증. 검색 조건 때문에 grid 에 보이지 않는 코드와의 중복은 서버가 검사한다
    const issues = validateCodeRows(rows, {
      keyField: "code",
      keyLabel: "코드",
      nameField: "codeName",
      nameLabel: "코드명",
      hasSortOrder: true,
      existingKeys: new Set(),
    });
    if (issues.length > 0) {
      setErrorRowIds(new Set(issues.map((i) => i.rowId)));
      setMessage({
        type: "error",
        text: VALIDATION_ERROR_TEXT,
        details: describeIssues(api, rows, issues, "code", "코드"),
      });
      const first = api?.getRowNode(issues[0].rowId);
      if (first?.rowIndex !== undefined && first?.rowIndex !== null) {
        api?.ensureIndexVisible(first.rowIndex);
      }
      return;
    }

    const plan = buildSavePlan(rows, "code", (r) => ({
      code: trimText(r.code),
      codeName: trimText(r.codeName),
      sortOrder: r.sortOrder,
      useYn: r.useYn,
      remark: r.remark ?? "",
    }));
    savingRef.current = true;
    try {
      const res = await apiRequest<SaveResult<CommonCode>>("/api/common-codes/save", {
        method: "POST",
        body: plan.payload,
      });
      setRows(applySaved(rows, res.saved, "code"));
      setErrorRowIds(new Set());
      const { created, updated, deleted } = res.counts;
      setMessage({
        type: "info",
        text: `저장했습니다. (신규 ${created}건, 수정 ${updated}건, 삭제 ${deleted}건)`,
      });
    } catch (e) {
      const err = saveErrorToMessage(e, plan, api, rows, "code", "코드");
      if (err) {
        setErrorRowIds(new Set(err.issues.map((i) => i.rowId)));
        setMessage(err.message);
        const first = err.issues[0] && api?.getRowNode(err.issues[0].rowId);
        if (first && first.rowIndex !== null && first.rowIndex !== undefined) {
          api?.ensureIndexVisible(first.rowIndex);
        }
      }
    } finally {
      savingRef.current = false;
    }
  }, [grid.hasChanges, rows, setRows, setErrorRowIds]);

  return (
    <>
      <PageTitle>공통코드 관리</PageTitle>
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
        <label className={styles.searchLabel} htmlFor="useFilter">
          사용여부
        </label>
        <select
          id="useFilter"
          className={styles.searchSelect}
          value={useFilter}
          onChange={(e) => setUseFilter(e.target.value as UseFilter)}
        >
          <option value="ALL">전체</option>
          <option value="Y">사용</option>
          <option value="N">미사용</option>
        </select>
        <span className={styles.spacer} />
        <button type="submit" className={styles.primaryButton}>
          조회
        </button>
      </form>

      <GridSection
        onAdd={handleAdd}
        onDelete={handleDelete}
        onSave={handleSave}
        message={message}
        gridClassName={styles.gridTall}
      >
        <AgGridReact<Row>
          ref={gridRef}
          theme={gridTheme}
          localeText={gridLocaleText}
          rowData={rows}
          columnDefs={columnDefs}
          defaultColDef={{ resizable: true, sortable: true, suppressMovable: true }}
          getRowId={getRowIdOf}
          rowSelection={{ mode: "singleRow", checkboxes: false, enableClickSelection: true }}
          rowClassRules={rowClassRules}
          animateRows={false}
          stopEditingWhenCellsLoseFocus
          onCellValueChanged={grid.onCellValueChanged}
        />
      </GridSection>
    </>
  );
}
