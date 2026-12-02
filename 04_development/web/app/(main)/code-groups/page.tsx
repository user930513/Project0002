"use client";

import { AgGridReact } from "ag-grid-react";
import type { ColDef, SelectionChangedEvent } from "ag-grid-community";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useUnsavedChangesGuard } from "@/components/AppShell";
import GridSection from "@/components/GridSection";
import PageTitle from "@/components/PageTitle";
import styles from "@/components/GridPage.module.css";
import { apiRequest } from "@/lib/api";
import { GROUP_HAS_DETAILS } from "@/lib/codeRules";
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
  saveErrorToMessage,
  sortOrderColumn,
  statusColumn,
  textColumn,
  trimText,
  useEditableRows,
  usageColumn,
  validateCodeRows,
} from "@/lib/editableGrid";
import type { CodeDetail, CodeGroup, CodeGroupWithCount, SaveResult } from "@/lib/types";

type GroupRow = EditRow<CodeGroup>;
type DetailRow = EditRow<CodeDetail>;

const UNSAVED_MOVE_CONFIRM = "저장하지 않은 변경 사항이 있습니다. 이동할까요?";
const UNSAVED_SEARCH_CONFIRM = "저장하지 않은 변경 사항이 있습니다. 다시 조회할까요?";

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

/** GET /api/code-groups: 그룹 목록과 그룹별 저장된 상세코드 수 */
async function fetchGroups(keyword: string): Promise<{ groups: CodeGroup[]; counts: Map<string, number> }> {
  const res = await apiRequest<{ items: CodeGroupWithCount[] }>(
    `/api/code-groups?${new URLSearchParams({ keyword })}`,
  );
  const counts = new Map<string, number>();
  const groups = res.items.map(({ detailCount, ...g }) => {
    counts.set(g.groupCode, detailCount);
    return g;
  });
  return { groups, counts };
}

function detailsUrl(groupCode: string): string {
  return `/api/code-groups/${encodeURIComponent(groupCode)}/details`;
}

const defaultColDef: ColDef = { resizable: true, sortable: true, suppressMovable: true };
const rowSelection = { mode: "singleRow", checkboxes: false, enableClickSelection: true } as const;

/** SCR-005 코드그룹 관리 (2-grid, 마스터-디테일) */
export default function CodeGroupsPage() {
  const masterRef = useRef<AgGridReact<GroupRow>>(null);
  const detailRef = useRef<AgGridReact<DetailRow>>(null);

  const [keyword, setKeyword] = useState("");
  const [masterMessage, setMasterMessage] = useState<GridMessage | null>(null);
  const [detailMessage, setDetailMessage] = useState<GridMessage | null>(null);
  const [selectedRowId, setSelectedRowId] = useState<string | null>(null);

  /** 그룹별 저장된 상세코드 수. 상세코드가 있는 그룹 삭제를 막는 데 쓴다 (서버도 다시 검사) */
  const [detailCounts, setDetailCounts] = useState<Map<string, number>>(new Map());
  const masterSavingRef = useRef(false);
  const detailSavingRef = useRef(false);
  /** 상세코드 조회 순번. 늦게 도착한 이전 그룹의 응답은 버린다 */
  const detailLoadSeq = useRef(0);

  const master = useEditableRows<CodeGroup>(emptyGroup);
  const detail = useEditableRows<CodeDetail>(emptyDetail);
  useUnsavedChangesGuard(master.hasChanges || detail.hasChanges);
  const loadMaster = master.load;

  // 처음 들어오면 전체 그룹을 조회한다. 다른 화면에 다녀오면(Next.js Activity 로 화면 상태가 남음)
  // 목업처럼 보던 내용을 그대로 두고 다시 조회하지 않는다. 최신 내용은 [조회]로 본다.
  const initialLoadRef = useRef(false);
  useEffect(() => {
    if (initialLoadRef.current) return;
    initialLoadRef.current = true;
    fetchGroups("")
      .then(({ groups, counts }) => {
        loadMaster(groups);
        setDetailCounts(counts);
      })
      .catch((e) => setMasterMessage(loadErrorToMessage(e)));
  }, [loadMaster]);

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
    async (group: GroupRow | null) => {
      const seq = ++detailLoadSeq.current;
      detail.load([]);
      setDetailMessage(null);
      if (!group || group._status === "신규") return;
      try {
        const res = await apiRequest<{ items: CodeDetail[] }>(detailsUrl(group.groupCode));
        if (seq === detailLoadSeq.current) detail.load(res.items);
      } catch (e) {
        if (seq === detailLoadSeq.current) setDetailMessage(loadErrorToMessage(e));
      }
    },
    [detail],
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
      void loadDetailsFor(selected);
    },
    [detail.hasChanges, selectedRowId, loadDetailsFor],
  );

  // ---------- 조회 ----------
  const handleSearch = useCallback(async () => {
    if (
      (master.hasChanges || detail.hasChanges) &&
      !window.confirm(UNSAVED_SEARCH_CONFIRM)
    ) {
      return;
    }
    try {
      const { groups, counts } = await fetchGroups(keyword);
      detailLoadSeq.current += 1; // 조회 전에 요청한 상세코드 응답은 버린다
      master.load(groups);
      setDetailCounts(counts);
      detail.load([]);
      setSelectedRowId(null);
      setMasterMessage(null);
      setDetailMessage(null);
    } catch (e) {
      setMasterMessage(loadErrorToMessage(e));
    }
  }, [master, detail, keyword]);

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
    if (selected._status !== "신규" && (detailCounts.get(selected.groupCode) ?? 0) > 0) {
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
  }, [master, detail, detailCounts, selectedRowId]);

  const handleMasterSave = useCallback(async () => {
    const api = masterRef.current?.api;
    const rows = master.rows;
    if (masterSavingRef.current) return;
    if (!master.hasChanges) {
      setMasterMessage({ type: "info", text: "저장할 변경 사항이 없습니다." });
      return;
    }
    // 검색 조건 때문에 grid 에 보이지 않는 그룹코드와의 중복은 서버가 검사한다
    const issues: ValidationIssue[] = validateCodeRows(rows, {
      keyField: "groupCode",
      keyLabel: "그룹코드",
      nameField: "groupName",
      nameLabel: "그룹명",
      hasSortOrder: false,
      existingKeys: new Set(),
    });
    for (const r of rows) {
      if (r._status === "삭제" && (detailCounts.get(r.groupCode) ?? 0) > 0) {
        issues.push({ rowId: r._rowId, message: GROUP_HAS_DETAILS });
      }
    }
    if (issues.length > 0) {
      master.setErrorRowIds(new Set(issues.map((i) => i.rowId)));
      setMasterMessage({
        type: "error",
        text: VALIDATION_ERROR_TEXT,
        details: describeIssues(api, rows, issues, "groupCode", "그룹코드"),
      });
      return;
    }

    const plan = buildSavePlan(rows, "groupCode", (r) => ({
      groupCode: trimText(r.groupCode),
      groupName: trimText(r.groupName),
      useYn: r.useYn,
      remark: r.remark ?? "",
    }));
    const selectedDeleted = rows.some((r) => r._status === "삭제" && r._rowId === selectedRowId);
    masterSavingRef.current = true;
    try {
      const res = await apiRequest<SaveResult<CodeGroup>>("/api/code-groups/save", {
        method: "POST",
        body: plan.payload,
      });
      master.setRows(applySaved(rows, res.saved, "groupCode"));
      master.setErrorRowIds(new Set());
      setDetailCounts((prev) => {
        const next = new Map(prev);
        for (const d of plan.payload.deleted) if (d.groupCode) next.delete(d.groupCode);
        for (const c of plan.payload.created) next.set(c.groupCode, 0);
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
      const err = saveErrorToMessage(e, plan, api, rows, "groupCode", "그룹코드");
      if (err) {
        master.setErrorRowIds(new Set(err.issues.map((i) => i.rowId)));
        setMasterMessage(err.message);
      }
    } finally {
      masterSavingRef.current = false;
    }
  }, [master, detail, detailCounts, selectedRowId]);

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

  const handleDetailSave = useCallback(async () => {
    const api = detailRef.current?.api;
    const rows = detail.rows;
    if (detailSavingRef.current) return;
    if (!detail.hasChanges) {
      setDetailMessage({ type: "info", text: "저장할 변경 사항이 없습니다." });
      return;
    }
    if (!selectedGroup || selectedGroup._status === "신규") {
      setDetailMessage({ type: "error", text: "저장된 코드그룹을 선택하세요." });
      return;
    }
    const groupCode = selectedGroup.groupCode;
    // 상세코드 grid 는 그룹의 상세코드를 모두 보여주므로 grid 안에서 중복을 검사한다 (서버도 다시 검사)
    const issues = validateCodeRows(rows, {
      keyField: "code",
      keyLabel: "코드",
      nameField: "codeName",
      nameLabel: "코드명",
      hasSortOrder: true,
      existingKeys: new Set(),
    });
    if (issues.length > 0) {
      detail.setErrorRowIds(new Set(issues.map((i) => i.rowId)));
      setDetailMessage({
        type: "error",
        text: VALIDATION_ERROR_TEXT,
        details: describeIssues(api, rows, issues, "code", "코드"),
      });
      return;
    }

    const plan = buildSavePlan(rows, "code", (r) => ({
      code: trimText(r.code),
      codeName: trimText(r.codeName),
      sortOrder: r.sortOrder,
      useYn: r.useYn,
      remark: r.remark ?? "",
    }));
    detailSavingRef.current = true;
    try {
      const res = await apiRequest<SaveResult<CodeDetail>>(`${detailsUrl(groupCode)}/save`, {
        method: "POST",
        body: plan.payload,
      });
      const nextRows = applySaved(rows, res.saved, "code");
      detail.setRows(nextRows);
      detail.setErrorRowIds(new Set());
      setDetailCounts((prev) => new Map(prev).set(groupCode, nextRows.length));
      const { created, updated, deleted } = res.counts;
      setDetailMessage({
        type: "info",
        text: `저장했습니다. (신규 ${created}건, 수정 ${updated}건, 삭제 ${deleted}건)`,
      });
    } catch (e) {
      const err = saveErrorToMessage(e, plan, api, rows, "code", "코드");
      if (err) {
        detail.setErrorRowIds(new Set(err.issues.map((i) => i.rowId)));
        setDetailMessage(err.message);
      }
    } finally {
      detailSavingRef.current = false;
    }
  }, [detail, selectedGroup]);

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
