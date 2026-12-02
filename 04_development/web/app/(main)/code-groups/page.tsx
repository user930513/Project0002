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
import type { CodeDetail, CodeGroup } from "@/lib/types";

type GroupRow = EditRow<CodeGroup>;
type DetailRow = EditRow<CodeDetail>;

const UNSAVED_MOVE_CONFIRM = "저장하지 않은 변경 사항이 있습니다. 이동할까요?";
const UNSAVED_SEARCH_CONFIRM = "저장하지 않은 변경 사항이 있습니다. 다시 조회할까요?";
const GROUP_HAS_DETAILS = "상세코드가 남아 있는 그룹은 삭제할 수 없습니다. 상세코드를 먼저 삭제하세요.";

function emptyGroup(): CodeGroup {
  return { groupCode: "", groupName: "", useYn: true, remark: "", createdAt: "", updatedAt: "" };
}

function emptyDetail(): CodeDetail {
  return {
    groupCode: "",
    code: "",
    codeName: "",
    sortOrder: 0,
    useYn: true,
    remark: "",
    createdAt: "",
    updatedAt: "",
  };
}

function filterGroups(data: CodeGroup[], keyword: string): CodeGroup[] {
  const kw = keyword.trim().toLowerCase();
  if (!kw) return data;
  return data.filter(
    (g) => g.groupCode.toLowerCase().includes(kw) || g.groupName.toLowerCase().includes(kw),
  );
}

const defaultColDef: ColDef = { resizable: true, sortable: true, suppressMovable: true };
const rowSelection = { mode: "singleRow", checkboxes: false, enableClickSelection: true } as const;

/** SCR-005 코드그룹 관리 (2-grid, 마스터-디테일) */
export default function CodeGroupsPage() {
  const { codeGroups, setCodeGroups, codeDetails, setCodeDetails } = useMockStore();
  const masterRef = useRef<AgGridReact<GroupRow>>(null);
  const detailRef = useRef<AgGridReact<DetailRow>>(null);

  const [keyword, setKeyword] = useState("");
  const [masterMessage, setMasterMessage] = useState<GridMessage | null>(null);
  const [detailMessage, setDetailMessage] = useState<GridMessage | null>(null);
  const [selectedRowId, setSelectedRowId] = useState<string | null>(null);

  const master = useEditableRows<CodeGroup>(emptyGroup, () => codeGroups);
  const detail = useEditableRows<CodeDetail>(emptyDetail);
  useUnsavedChangesGuard(master.hasChanges || detail.hasChanges);

  const selectedGroup = master.rows.find((r) => r._rowId === selectedRowId) ?? null;
  const detailAddBlockedReason = !selectedGroup
    ? "코드그룹을 먼저 선택하세요."
    : selectedGroup._status === "신규"
      ? "선택한 코드그룹을 먼저 저장하세요."
      : null;

  // ---------- 컬럼 ----------
  const masterColumns = useMemo<ColDef<GroupRow>[]>(
    () => [
      statusColumn<CodeGroup>(),
      textColumn<CodeGroup>("그룹코드", "groupCode", 50, {
        width: 180,
        editable: editableFor<CodeGroup>("groupCode"),
      }),
      textColumn<CodeGroup>("그룹명", "groupName", 100, { flex: 1, minWidth: 180 }),
      usageColumn<CodeGroup>(),
      textColumn<CodeGroup>("비고", "remark", 500, { flex: 1.5, minWidth: 200 }),
    ],
    [],
  );

  const detailColumns = useMemo<ColDef<DetailRow>[]>(
    () => [
      statusColumn<CodeDetail>(),
      textColumn<CodeDetail>("코드", "code", 50, {
        width: 160,
        editable: editableFor<CodeDetail>("code"),
      }),
      textColumn<CodeDetail>("코드명", "codeName", 100, { flex: 1, minWidth: 160 }),
      sortOrderColumn<CodeDetail>(),
      usageColumn<CodeDetail>(),
      textColumn<CodeDetail>("비고", "remark", 500, { flex: 1.5, minWidth: 200 }),
    ],
    [],
  );

  const masterRowClassRules = useMemo(
    () => errorRowClassRules<CodeGroup>(master.errorRowIds),
    [master.errorRowIds],
  );
  const detailRowClassRules = useMemo(
    () => errorRowClassRules<CodeDetail>(detail.errorRowIds),
    [detail.errorRowIds],
  );
  useEffect(() => {
    masterRef.current?.api?.redrawRows();
  }, [masterRowClassRules]);
  useEffect(() => {
    detailRef.current?.api?.redrawRows();
  }, [detailRowClassRules]);

  const loadDetailsFor = useCallback(
    (group: GroupRow | null) => {
      if (!group || group._status === "신규") {
        detail.load([]);
      } else {
        detail.load(codeDetails.filter((d) => d.groupCode === group.groupCode));
      }
      setDetailMessage(null);
    },
    [detail, codeDetails],
  );

  // ---------- 마스터 선택 ----------
  const handleMasterSelectionChanged = useCallback(
    (e: SelectionChangedEvent<GroupRow>) => {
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
    if (
      (master.hasChanges || detail.hasChanges) &&
      !window.confirm(UNSAVED_SEARCH_CONFIRM)
    ) {
      return;
    }
    master.load(filterGroups(codeGroups, keyword));
    detail.load([]);
    setSelectedRowId(null);
    setMasterMessage(null);
    setDetailMessage(null);
  }, [master, detail, codeGroups, keyword]);

  // ---------- 마스터 행 추가·삭제·저장 ----------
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
    if (selected._status !== "신규" && codeDetails.some((d) => d.groupCode === selected.groupCode)) {
      setMasterMessage({ type: "error", text: GROUP_HAS_DETAILS });
      return;
    }
    master.markDeleted(selected._rowId);
    if (selected._status === "신규" && selected._rowId === selectedRowId) {
      setSelectedRowId(null);
      detail.load([]);
    }
    setMasterMessage(null);
    master.setErrorRowIds(new Set());
  }, [master, detail, codeDetails, selectedRowId]);

  const handleMasterSave = useCallback(() => {
    const api = masterRef.current?.api;
    const rows = master.rows;
    if (!master.hasChanges) {
      setMasterMessage({ type: "info", text: "저장할 변경 사항이 없습니다." });
      return;
    }
    const savedInGrid = new Set(rows.filter((r) => r._status !== "신규").map((r) => r.groupCode));
    const existingKeys = new Set(
      codeGroups.map((g) => g.groupCode).filter((k) => !savedInGrid.has(k)),
    );
    const issues: ValidationIssue[] = validateCodeRows(rows, {
      keyField: "groupCode",
      keyLabel: "그룹코드",
      nameField: "groupName",
      nameLabel: "그룹명",
      hasSortOrder: false,
      existingKeys,
    });
    for (const r of rows) {
      if (r._status === "삭제" && codeDetails.some((d) => d.groupCode === r.groupCode)) {
        issues.push({ rowId: r._rowId, message: GROUP_HAS_DETAILS });
      }
    }
    if (issues.length > 0) {
      master.setErrorRowIds(new Set(issues.map((i) => i.rowId)));
      setMasterMessage({
        type: "error",
        text: "입력 오류가 있어 저장하지 않았습니다. 아래 행을 확인하세요.",
        details: describeIssues(api, rows, issues, "groupCode", "그룹코드"),
      });
      return;
    }

    const now = new Date().toISOString();
    let added = 0;
    let modified = 0;
    let deleted = 0;
    const deletedKeys = new Set<string>();
    const modifiedByKey = new Map<string, CodeGroup>();
    const newGroups: CodeGroup[] = [];
    const nextRows: GroupRow[] = [];
    let selectedDeleted = false;

    for (const r of rows) {
      if (r._status === "삭제") {
        deletedKeys.add(r.groupCode);
        deleted += 1;
        if (r._rowId === selectedRowId) selectedDeleted = true;
        continue;
      }
      if (r._status === "") {
        nextRows.push(r);
        continue;
      }
      const clean: CodeGroup = {
        ...stripRow(r),
        groupCode: trimText(r.groupCode),
        groupName: trimText(r.groupName),
        remark: r.remark ?? "",
        updatedAt: now,
        createdAt: r._status === "신규" ? now : r.createdAt,
      };
      if (r._status === "신규") {
        newGroups.push(clean);
        added += 1;
      } else {
        modifiedByKey.set(clean.groupCode, clean);
        modified += 1;
      }
      nextRows.push({ ...clean, _rowId: r._rowId, _status: "" });
    }

    setCodeGroups([
      ...codeGroups
        .filter((g) => !deletedKeys.has(g.groupCode))
        .map((g) => modifiedByKey.get(g.groupCode) ?? g),
      ...newGroups,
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
  }, [master, detail, codeGroups, codeDetails, setCodeGroups, selectedRowId]);

  // ---------- 디테일 행 추가·삭제·저장 ----------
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
    if (!selectedGroup || selectedGroup._status === "신규") {
      setDetailMessage({ type: "error", text: "저장된 코드그룹을 선택하세요." });
      return;
    }
    const groupCode = selectedGroup.groupCode;
    const savedInGrid = new Set(rows.filter((r) => r._status !== "신규").map((r) => r.code));
    const existingKeys = new Set(
      codeDetails
        .filter((d) => d.groupCode === groupCode)
        .map((d) => d.code)
        .filter((k) => !savedInGrid.has(k)),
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
      detail.setErrorRowIds(new Set(issues.map((i) => i.rowId)));
      setDetailMessage({
        type: "error",
        text: "입력 오류가 있어 저장하지 않았습니다. 아래 행을 확인하세요.",
        details: describeIssues(api, rows, issues, "code", "코드"),
      });
      return;
    }

    const now = new Date().toISOString();
    let added = 0;
    let modified = 0;
    let deleted = 0;
    const deletedCodes = new Set<string>();
    const modifiedByCode = new Map<string, CodeDetail>();
    const newDetails: CodeDetail[] = [];
    const nextRows: DetailRow[] = [];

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
      const clean: CodeDetail = {
        ...stripRow(r),
        groupCode,
        code: trimText(r.code),
        codeName: trimText(r.codeName),
        remark: r.remark ?? "",
        updatedAt: now,
        createdAt: r._status === "신규" ? now : r.createdAt,
      };
      if (r._status === "신규") {
        newDetails.push(clean);
        added += 1;
      } else {
        modifiedByCode.set(clean.code, clean);
        modified += 1;
      }
      nextRows.push({ ...clean, _rowId: r._rowId, _status: "" });
    }

    setCodeDetails([
      ...codeDetails
        .filter((d) => !(d.groupCode === groupCode && deletedCodes.has(d.code)))
        .map((d) => (d.groupCode === groupCode ? (modifiedByCode.get(d.code) ?? d) : d)),
      ...newDetails,
    ]);
    detail.setRows(nextRows);
    detail.setErrorRowIds(new Set());
    setDetailMessage({
      type: "info",
      text: `저장했습니다. (신규 ${added}건, 수정 ${modified}건, 삭제 ${deleted}건)`,
    });
  }, [detail, selectedGroup, codeDetails, setCodeDetails]);

  return (
    <>
      <PageTitle>코드그룹 관리</PageTitle>
      <form
        className={styles.searchBar}
        onSubmit={(e) => {
          e.preventDefault();
          handleSearch();
        }}
      >
        <label className={styles.searchLabel} htmlFor="keyword">
          그룹코드/그룹명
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
        title="코드그룹"
        onAdd={handleMasterAdd}
        onDelete={handleMasterDelete}
        onSave={handleMasterSave}
        message={masterMessage}
        gridClassName={styles.gridMaster}
      >
        <AgGridReact<GroupRow>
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
        title={`상세코드 : ${selectedGroup ? selectedGroup.groupName || "(그룹명 없음)" : "선택한 그룹 없음"}`}
        hint={detailAddBlockedReason ?? undefined}
        addDisabled={!!detailAddBlockedReason}
        onAdd={handleDetailAdd}
        onDelete={handleDetailDelete}
        onSave={handleDetailSave}
        message={detailMessage}
        gridClassName={styles.gridDetail}
      >
        <AgGridReact<DetailRow>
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
