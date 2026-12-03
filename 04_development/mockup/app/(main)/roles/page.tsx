"use client";

import { AgGridReact } from "ag-grid-react";
import type { ColDef, EditableCallbackParams } from "ag-grid-community";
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
import { TOP_ROLE_LEVEL, useScreenPermission } from "@/lib/permission";
import type { RoleMst } from "@/lib/types";

type Row = EditRow<RoleMst>;

const UNSAVED_SEARCH_CONFIRM = "저장하지 않은 변경 사항이 있습니다. 다시 조회할까요?";
const ROLE_IS_MINE = "본인 그룹의 롤은 삭제할 수 없습니다.";
const ROLE_IN_USE = "그룹이 쓰고 있는 롤은 삭제할 수 없습니다.";
const ROLE_LVL_MIN = 1;
const SELF_ROLE_UNUSED = "본인 그룹의 롤은 미사용으로 바꿀 수 없습니다.";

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

function filterRoles(data: RoleMst[], keyword: string): RoleMst[] {
  const kw = keyword.trim().toLowerCase();
  if (!kw) return data;
  return data.filter(
    (r) => r.roleCd.toLowerCase().includes(kw) || r.roleNm.toLowerCase().includes(kw),
  );
}

/**
 * SCR-007 롤 관리 (1-grid: role_mst)
 * - 레벨은 1~9 정수, 9가 최고 레벨 (D-025)
 * - 그룹이 쓰고 있는 롤은 삭제할 수 없다. 본인 그룹의 롤은 삭제할 수 없고 레벨·미사용도 바꿀 수 없다 (D-028, D-029)
 */
export default function RolesPage() {
  const { roles, setRoles, groups, currentUser } = useMockStore();
  const readOnly = !useScreenPermission().save;
  const myRoleCd = groups.find((g) => g.grpCd === currentUser?.grpCd)?.roleCd ?? null;

  const gridRef = useRef<AgGridReact<Row>>(null);
  const [keyword, setKeyword] = useState("");
  const [message, setMessage] = useState<GridMessage | null>(null);

  const grid = useEditableRows<RoleMst>(emptyRole, () => roles);
  const { rows, setRows, errorRowIds, setErrorRowIds } = grid;
  useUnsavedChangesGuard(grid.hasChanges);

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
              editableFor<RoleMst>()(p) &&
              !(p.data?._status !== "신규" && p.data?.roleCd === myRoleCd),
          },
          sortOrderColumn<RoleMst>(),
          {
            ...usageColumn<RoleMst>(),
            // 본인 그룹의 롤은 미사용으로 바꿀 수 없다 (D-029)
            editable: (p: EditableCallbackParams<Row>) =>
              editableFor<RoleMst>()(p) &&
              !(p.data?._status !== "신규" && p.data?.roleCd === myRoleCd),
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
      if (groups.some((g) => g.roleCd === roleCd)) return ROLE_IN_USE;
      return null;
    },
    [myRoleCd, groups],
  );

  const handleSearch = useCallback(() => {
    if (grid.hasChanges && !window.confirm(UNSAVED_SEARCH_CONFIRM)) return;
    grid.load(filterRoles(roles, keyword));
    setMessage(null);
  }, [grid, roles, keyword]);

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

  const handleSave = useCallback(() => {
    const api = gridRef.current?.api;
    if (!grid.hasChanges) {
      setMessage({ type: "info", text: "저장할 변경 사항이 없습니다." });
      return;
    }
    const savedInGrid = new Set(rows.filter((r) => r._status !== "신규").map((r) => r.roleCd));
    const existingKeys = new Set(roles.map((r) => r.roleCd).filter((k) => !savedInGrid.has(k)));
    const issues: ValidationIssue[] = validateCodeRows(rows, {
      keyField: "roleCd",
      keyLabel: "롤코드",
      nameField: "roleNm",
      nameLabel: "롤명",
      hasSortOrder: true,
      existingKeys,
    });
    for (const r of rows) {
      if (r._status === "신규" || r._status === "수정") {
        const lvl = r.roleLvl;
        if (
          lvl === null ||
          lvl === undefined ||
          !Number.isInteger(Number(lvl)) ||
          Number(lvl) < ROLE_LVL_MIN ||
          Number(lvl) > TOP_ROLE_LEVEL
        ) {
          issues.push({
            rowId: r._rowId,
            message: `레벨은 ${ROLE_LVL_MIN}~${TOP_ROLE_LEVEL}의 정수로 입력해야 합니다.`,
          });
        }
      }
      if (r._status === "수정" && r.roleCd === myRoleCd) {
        const saved = roles.find((x) => x.roleCd === r.roleCd);
        if (saved && saved.roleLvl !== r.roleLvl) {
          issues.push({ rowId: r._rowId, message: "본인 그룹의 롤은 레벨을 바꿀 수 없습니다." });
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
        text: "입력 오류가 있어 저장하지 않았습니다. 아래 행을 확인하세요.",
        details: describeIssues(api, rows, issues, "roleCd", "롤코드"),
      });
      return;
    }

    const now = new Date().toISOString();
    let added = 0;
    let modified = 0;
    let deleted = 0;
    const deletedKeys = new Set<string>();
    const modifiedByKey = new Map<string, RoleMst>();
    const newRoles: RoleMst[] = [];
    const nextRows: Row[] = [];

    for (const r of rows) {
      if (r._status === "삭제") {
        deletedKeys.add(r.roleCd);
        deleted += 1;
        continue;
      }
      if (r._status === "") {
        nextRows.push(r);
        continue;
      }
      const clean: RoleMst = {
        ...stripRow(r),
        roleCd: trimText(r.roleCd),
        roleNm: trimText(r.roleNm),
        roleLvl: Number(r.roleLvl),
        rmk: r.rmk ?? "",
        updDt: now,
        regDt: r._status === "신규" ? now : r.regDt,
      };
      if (r._status === "신규") {
        newRoles.push(clean);
        added += 1;
      } else {
        modifiedByKey.set(clean.roleCd, clean);
        modified += 1;
      }
      nextRows.push({ ...clean, _rowId: r._rowId, _status: "" });
    }

    setRoles([
      ...roles
        .filter((r) => !deletedKeys.has(r.roleCd))
        .map((r) => modifiedByKey.get(r.roleCd) ?? r),
      ...newRoles,
    ]);
    setRows(nextRows);
    setErrorRowIds(new Set());
    setMessage({
      type: "info",
      text: `저장했습니다. (신규 ${added}건, 수정 ${modified}건, 삭제 ${deleted}건)`,
    });
  }, [
    grid.hasChanges,
    rows,
    roles,
    setRoles,
    setRows,
    setErrorRowIds,
    myRoleCd,
    deleteBlockedReason,
  ]);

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
