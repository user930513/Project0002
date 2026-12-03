"use client";

import { AgGridReact } from "ag-grid-react";
import type { ColDef, EditableCallbackParams } from "ag-grid-community";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  useCurrentUser,
  useRefreshSession,
  useScreenPermission,
  useUnsavedChangesGuard,
} from "@/components/AppShell";
import GridSection from "@/components/GridSection";
import PageTitle from "@/components/PageTitle";
import styles from "@/components/GridPage.module.css";
import { apiRequest } from "@/lib/api";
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
import {
  ROLE_IN_USE,
  ROLE_IS_MINE,
  SELF_ROLE_LVL_CHANGE,
  SELF_ROLE_UNUSED,
  roleLvlIssue,
} from "@/lib/permissionRules";
import type { RoleMst, RoleMstWithCount, SaveResult } from "@/lib/types";

type Row = EditRow<RoleMst>;

const UNSAVED_SEARCH_CONFIRM = "저장하지 않은 변경 사항이 있습니다. 다시 조회할까요?";

function emptyRole(): RoleMst {
  return {
    roleCd: "",
    roleNm: "",
    roleLvl: null,
    sortOrd: 0,
    useYn: true,
    rmk: "",
    regDt: "",
    updDt: "",
  };
}

/** GET /api/roles: 롤 목록과 롤별 사용하는 그룹 수 */
async function fetchRoles(keyword: string): Promise<{ roles: RoleMst[]; grpCounts: Map<string, number> }> {
  const res = await apiRequest<{ items: RoleMstWithCount[] }>(`/api/roles?${new URLSearchParams({ keyword })}`);
  const grpCounts = new Map<string, number>();
  const roles = res.items.map(({ grpCount, ...r }) => {
    grpCounts.set(r.roleCd, grpCount);
    return r;
  });
  return { roles, grpCounts };
}

/**
 * SCR-007 롤 관리 (1-grid: role_mst)
 * - 레벨은 1~9 정수, 9가 최고 레벨 (D-025)
 * - 그룹이 쓰고 있는 롤은 삭제할 수 없다. 본인 그룹의 롤은 삭제할 수 없고 레벨·미사용도 바꿀 수 없다 (D-028, D-029)
 *   (서버도 같은 규칙으로 거절한다)
 */
export default function RolesPage() {
  const currentUser = useCurrentUser();
  const readOnly = !useScreenPermission().save;
  const refreshSession = useRefreshSession();
  const myRoleCd = currentUser?.roleCd || null;

  const gridRef = useRef<AgGridReact<Row>>(null);
  const [keyword, setKeyword] = useState("");
  const [message, setMessage] = useState<GridMessage | null>(null);
  /** 롤별 사용하는 그룹 수 (서버도 다시 검사) */
  const [grpCounts, setGrpCounts] = useState<Map<string, number>>(new Map());
  /** 저장된 레벨 (본인 롤 레벨 변경 검사용) */
  const savedLvlRef = useRef<Map<string, number | null>>(new Map());
  const savingRef = useRef(false);

  const grid = useEditableRows<RoleMst>(emptyRole);
  const { rows, setRows, errorRowIds, setErrorRowIds } = grid;
  const loadRows = grid.load;
  useUnsavedChangesGuard(grid.hasChanges);

  const applyLoaded = useCallback(
    (roles: RoleMst[], counts: Map<string, number>) => {
      savedLvlRef.current = new Map(roles.map((r) => [r.roleCd, r.roleLvl]));
      setGrpCounts(counts);
      loadRows(roles);
    },
    [loadRows],
  );

  // 화면에 들어올 때마다 전체 롤을 DB 에서 조회한다.
  // ref 는 개발 모드(StrictMode)에서 effect 가 두 번 실행되어 두 번 조회하는 것을 막는다.
  const initialLoadRef = useRef(false);
  useEffect(() => {
    if (initialLoadRef.current) return;
    initialLoadRef.current = true;
    fetchRoles("")
      .then(({ roles, grpCounts: counts }) => applyLoaded(roles, counts))
      .catch((e) => setMessage(loadErrorToMessage(e)));
  }, [applyLoaded]);

  const columnDefs = useMemo<ColDef<Row>[]>(
    () =>
      readOnlyColumns<RoleMst>(
        [
          statusColumn<RoleMst>(),
          textColumn<RoleMst>("롤코드", "roleCd", 50, {
            width: 160,
            editable: editableFor<RoleMst>("roleCd"),
          }),
          textColumn<RoleMst>("롤명", "roleNm", 100, { flex: 1, minWidth: 160 }),
          {
            headerName: "레벨",
            field: "roleLvl",
            width: 90,
            cellEditor: "agNumberCellEditor",
            // 소수·범위 밖 값을 편집기가 자르거나 되돌리지 않게 precision·min·max 를 두지 않는다.
            // 입력한 값을 그대로 두고 저장할 때 오류로 표시한다 (SCR-007, D-031)
            cellDataType: "number",
            type: "rightAligned",
            // 본인 그룹의 롤은 레벨을 바꿀 수 없다 (D-028)
            editable: (p: EditableCallbackParams<Row>) =>
              editableFor<RoleMst>()(p) && !(p.data?._status !== "신규" && p.data?.roleCd === myRoleCd),
          },
          sortOrderColumn<RoleMst>(),
          {
            ...usageColumn<RoleMst>(),
            // 본인 그룹의 롤은 미사용으로 바꿀 수 없다 (D-029)
            editable: (p: EditableCallbackParams<Row>) =>
              editableFor<RoleMst>()(p) && !(p.data?._status !== "신규" && p.data?.roleCd === myRoleCd),
          },
          textColumn<RoleMst>("비고", "rmk", 500, { flex: 1.5, minWidth: 200 }),
        ],
        readOnly,
      ),
    [myRoleCd, readOnly],
  );

  const rowClassRules = useMemo(() => errorRowClassRules<RoleMst>(errorRowIds), [errorRowIds]);
  useEffect(() => {
    gridRef.current?.api?.redrawRows();
  }, [rowClassRules]);

  /** 저장된 롤을 삭제할 수 없는 이유 (없으면 null) */
  const deleteBlockedReason = useCallback(
    (roleCd: string): string | null => {
      if (roleCd === myRoleCd) return ROLE_IS_MINE;
      if ((grpCounts.get(roleCd) ?? 0) > 0) return ROLE_IN_USE;
      return null;
    },
    [myRoleCd, grpCounts],
  );

  const handleSearch = useCallback(async () => {
    if (grid.hasChanges && !window.confirm(UNSAVED_SEARCH_CONFIRM)) return;
    try {
      const { roles, grpCounts: counts } = await fetchRoles(keyword);
      applyLoaded(roles, counts);
      setMessage(null);
    } catch (e) {
      setMessage(loadErrorToMessage(e));
    }
  }, [grid.hasChanges, keyword, applyLoaded]);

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
    const reason = selected._status === "신규" ? null : deleteBlockedReason(selected.roleCd);
    if (reason) {
      setMessage({ type: "error", text: reason });
      return;
    }
    grid.markDeleted(selected._rowId);
    setMessage(null);
    setErrorRowIds(new Set());
  }, [grid, deleteBlockedReason, setErrorRowIds]);

  const handleSave = useCallback(async () => {
    const api = gridRef.current?.api;
    if (savingRef.current) return;
    if (!grid.hasChanges) {
      setMessage({ type: "info", text: "저장할 변경 사항이 없습니다." });
      return;
    }
    // 검색 조건 때문에 grid 에 보이지 않는 롤과의 중복은 서버가 검사한다
    const issues: ValidationIssue[] = validateCodeRows(rows, {
      keyField: "roleCd",
      keyLabel: "롤코드",
      nameField: "roleNm",
      nameLabel: "롤명",
      hasSortOrder: true,
      existingKeys: new Set(),
    });
    for (const r of rows) {
      if (r._status === "신규" || r._status === "수정") {
        const lvlIssue = roleLvlIssue(r.roleLvl);
        if (lvlIssue) issues.push({ rowId: r._rowId, message: lvlIssue });
      }
      if (r._status === "수정" && r.roleCd === myRoleCd) {
        const savedLvl = savedLvlRef.current.get(r.roleCd);
        if (savedLvl !== undefined && savedLvl !== r.roleLvl) {
          issues.push({ rowId: r._rowId, message: SELF_ROLE_LVL_CHANGE });
        }
        if (!r.useYn) issues.push({ rowId: r._rowId, message: SELF_ROLE_UNUSED });
      }
      if (r._status === "삭제") {
        const reason = deleteBlockedReason(r.roleCd);
        if (reason) issues.push({ rowId: r._rowId, message: reason });
      }
    }
    if (issues.length > 0) {
      setErrorRowIds(new Set(issues.map((i) => i.rowId)));
      setMessage({
        type: "error",
        text: VALIDATION_ERROR_TEXT,
        details: describeIssues(api, rows, issues, "roleCd", "롤코드"),
      });
      return;
    }

    const plan = buildSavePlan(rows, "roleCd", (r) => ({
      roleCd: trimText(r.roleCd),
      roleNm: trimText(r.roleNm),
      roleLvl: r.roleLvl === null ? null : Number(r.roleLvl),
      sortOrd: r.sortOrd,
      useYn: r.useYn,
      rmk: r.rmk ?? "",
    }));
    savingRef.current = true;
    try {
      const res = await apiRequest<SaveResult<RoleMst>>("/api/roles/save", {
        method: "POST",
        body: plan.payload,
      });
      setRows(applySaved(rows, res.saved, "roleCd"));
      setErrorRowIds(new Set());
      for (const d of plan.payload.deleted) if (d.roleCd) savedLvlRef.current.delete(d.roleCd);
      for (const s of res.saved) savedLvlRef.current.set(s.roleCd, s.roleLvl);
      setGrpCounts((prev) => {
        const next = new Map(prev);
        for (const c of plan.payload.created) next.set(c.roleCd, 0);
        return next;
      });
      const { created, updated, deleted } = res.counts;
      setMessage({
        type: "info",
        text: `저장했습니다. (신규 ${created}건, 수정 ${updated}건, 삭제 ${deleted}건)`,
      });
      // 롤의 레벨·사용여부가 바뀌면 메뉴와 화면 권한이 바뀔 수 있다
      void refreshSession();
    } catch (e) {
      const err = saveErrorToMessage(e, plan, api, rows, "roleCd", "롤코드");
      if (err) {
        setErrorRowIds(new Set(err.issues.map((i) => i.rowId)));
        setMessage(err.message);
      }
    } finally {
      savingRef.current = false;
    }
  }, [grid.hasChanges, rows, setRows, setErrorRowIds, myRoleCd, deleteBlockedReason, refreshSession]);

  return (
    <>
      <PageTitle>롤 관리</PageTitle>
      <form
        className={styles.searchBar}
        onSubmit={(e) => {
          e.preventDefault();
          handleSearch();
        }}
      >
        <label className={styles.searchLabel} htmlFor="keyword">
          롤코드/롤명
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
        readOnly={readOnly}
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
