"use client";

import { AgGridReact } from "ag-grid-react";
import type { ColDef } from "ag-grid-community";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useUnsavedChangesGuard } from "@/components/AppShell";
import GridSection from "@/components/GridSection";
import PageTitle from "@/components/PageTitle";
import styles from "@/components/GridPage.module.css";
import {
  type EditRow,
  type GridMessage,
  dateTimeFormatter,
  describeIssues,
  editableFor,
  errorRowClassRules,
  getRowIdOf,
  gridLocaleText,
  gridTheme,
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
import type { CommonCode } from "@/lib/types";

type Row = EditRow<CommonCode>;
type UseFilter = "ALL" | "Y" | "N";

function emptyCommonCode(): CommonCode {
  return { code: "", codeName: "", sortOrder: 0, useYn: true, remark: "", createdAt: "", updatedAt: "" };
}

function filterCodes(data: CommonCode[], keyword: string, useFilter: UseFilter): CommonCode[] {
  const kw = keyword.trim().toLowerCase();
  return data.filter((c) => {
    if (useFilter === "Y" && !c.useYn) return false;
    if (useFilter === "N" && c.useYn) return false;
    if (!kw) return true;
    return c.code.toLowerCase().includes(kw) || c.codeName.toLowerCase().includes(kw);
  });
}

/** SCR-004 공통코드 관리 (1-grid) */
export default function CommonCodesPage() {
  const { commonCodes, setCommonCodes } = useMockStore();
  const gridRef = useRef<AgGridReact<Row>>(null);
  const [keyword, setKeyword] = useState("");
  const [useFilter, setUseFilter] = useState<UseFilter>("ALL");
  const [message, setMessage] = useState<GridMessage | null>(null);

  const grid = useEditableRows<CommonCode>(emptyCommonCode, () => commonCodes);
  const { rows, setRows, errorRowIds, setErrorRowIds } = grid;
  useUnsavedChangesGuard(grid.hasChanges);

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

  const handleSearch = useCallback(() => {
    if (grid.hasChanges && !window.confirm("저장하지 않은 변경 사항이 있습니다. 다시 조회할까요?")) {
      return;
    }
    grid.load(filterCodes(commonCodes, keyword, useFilter));
    setMessage(null);
  }, [grid, commonCodes, keyword, useFilter]);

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

  const handleSave = useCallback(() => {
    const api = gridRef.current?.api;
    if (!grid.hasChanges) {
      setMessage({ type: "info", text: "저장할 변경 사항이 없습니다." });
      return;
    }

    // 검색 조건 때문에 grid 에 보이지 않는 저장된 코드도 중복 검사에 넣는다
    const savedInGrid = new Set(rows.filter((r) => r._status !== "신규").map((r) => r.code));
    const existingKeys = new Set(
      commonCodes.map((c) => c.code).filter((code) => !savedInGrid.has(code)),
    );
    const issues = validateCodeRows(rows, {
      keyField: "code",
      keyLabel: "코드",
      nameField: "codeName",
      nameLabel: "코드명",
      hasSortOrder: true,
      existingKeys,
    });
    if (issues.length > 0) {
      setErrorRowIds(new Set(issues.map((i) => i.rowId)));
      setMessage({
        type: "error",
        text: "입력 오류가 있어 저장하지 않았습니다. 아래 행을 확인하세요.",
        details: describeIssues(api, rows, issues, "code", "코드"),
      });
      const first = api?.getRowNode(issues[0].rowId);
      if (first?.rowIndex !== undefined && first?.rowIndex !== null) {
        api?.ensureIndexVisible(first.rowIndex);
      }
      return;
    }

    const now = new Date().toISOString();
    let added = 0;
    let modified = 0;
    let deleted = 0;
    const deletedCodes = new Set<string>();
    const modifiedByCode = new Map<string, CommonCode>();
    const newCodes: CommonCode[] = [];
    const nextRows: Row[] = [];

    for (const r of rows) {
      if (r._status === "삭제") {
        deletedCodes.add(r.code);
        deleted += 1;
        continue;
      }
      if (r._status === "") {
        nextRows.push(r);
        continue;
      }
      const clean: CommonCode = {
        ...stripRow(r),
        code: trimText(r.code),
        codeName: trimText(r.codeName),
        remark: r.remark ?? "",
        updatedAt: now,
        createdAt: r._status === "신규" ? now : r.createdAt,
      };
      if (r._status === "신규") {
        newCodes.push(clean);
        added += 1;
      } else {
        modifiedByCode.set(clean.code, clean);
        modified += 1;
      }
      nextRows.push({ ...clean, _rowId: r._rowId, _status: "" });
    }

    setCommonCodes([
      ...commonCodes
        .filter((c) => !deletedCodes.has(c.code))
        .map((c) => modifiedByCode.get(c.code) ?? c),
      ...newCodes,
    ]);
    setRows(nextRows);
    setErrorRowIds(new Set());
    setMessage({
      type: "info",
      text: `저장했습니다. (신규 ${added}건, 수정 ${modified}건, 삭제 ${deleted}건)`,
    });
  }, [grid.hasChanges, rows, commonCodes, setCommonCodes, setRows, setErrorRowIds]);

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
