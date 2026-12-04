"use client";

import { AgGridReact } from "ag-grid-react";
import type {
  CellValueChangedEvent,
  ColDef,
  EditableCallbackParams,
  SelectionChangedEvent,
  ValueFormatterParams,
} from "ag-grid-community";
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
import { DEFAULT_GRP_CD } from "@/lib/mockData";
import { useMockStore } from "@/lib/MockStore";
import { TOP_ROLE_LEVEL, useScreenPermission } from "@/lib/permission";
import type { MenuUserRole, UserGrp } from "@/lib/types";

/** 아래 grid 한 행: 소메뉴 1개와 고른 그룹의 조회·저장 권한 */
interface PermLine {
  menuCd: string;
  menuDtlCd: string;
  menuNm: string;
  menuDtlNm: string;
  menuUrl: string;
  readYn: boolean;
  saveYn: boolean;
}

type MstRow = EditRow<UserGrp>;
type PermRow = EditRow<PermLine>;

/** 그룹 관리 화면 경로. 본인 그룹의 이 화면 저장 권한은 끌 수 없다 (D-028) */
const GROUP_ADMIN_URL = "/groups";

const UNSAVED_MOVE_CONFIRM = "저장하지 않은 변경 사항이 있습니다. 이동할까요?";
const UNSAVED_SEARCH_CONFIRM = "저장하지 않은 변경 사항이 있습니다. 다시 조회할까요?";
const GRP_IS_MINE = "본인이 속한 그룹은 삭제할 수 없습니다.";
const GRP_IS_DEFAULT = "기본 그룹(DEFAULT)은 삭제할 수 없습니다.";
const GRP_HAS_USERS = "소속 사용자가 있는 그룹은 삭제할 수 없습니다.";
const SELF_GRP_UNUSED = "본인 그룹은 미사용으로 바꿀 수 없습니다.";
const SELF_GRP_ADMIN_SAVE = "본인 그룹의 그룹 관리 저장 권한은 끌 수 없습니다.";
const SAVE_GROUP_FIRST = "그룹을 먼저 저장하세요.";
const TOP_LEVEL_LOCKED = "최고 레벨 롤이라 모든 화면을 쓸 수 있습니다.";

function emptyGrp(): UserGrp {
  return {
    grpCd: "",
    grpNm: "",
    roleCd: "",
    sortOrd: 0,
    useYn: true,
    rmk: "",
    regDt: "",
    updDt: "",
  };
}

function emptyPerm(): PermLine {
  return {
    menuCd: "",
    menuDtlCd: "",
    menuNm: "",
    menuDtlNm: "",
    menuUrl: "",
    readYn: false,
    saveYn: false,
  };
}

/** roleFilter: "ALL" 또는 롤코드 */
function filterGrp(data: UserGrp[], keyword: string, roleFilter: string): UserGrp[] {
  const kw = keyword.trim().toLowerCase();
  return data.filter((g) => {
    if (roleFilter !== "ALL" && g.roleCd !== roleFilter) return false;
    if (!kw) return true;
    return g.grpCd.toLowerCase().includes(kw) || g.grpNm.toLowerCase().includes(kw);
  });
}

const defaultColDef: ColDef = { resizable: true, sortable: true, suppressMovable: true };
const rowSelection = { mode: "singleRow", checkboxes: false, enableClickSelection: true } as const;

/**
 * SCR-006 그룹 관리 (2-grid: user_grp - 그룹별 화면 권한 menu_user_role)
 * - 아래 grid 는 "사용" 소메뉴를 모두 보여주고 조회·저장 체크박스만 바꾼다 (행 추가·삭제 없음)
 * - 삭제 제한·본인 보호: screen-design.md SCR-006, D-028, D-029
 * - 최고 레벨 그룹은 체크 값을 잠근 채 보여주고 아래 grid [저장]을 숨긴다 (D-029)
 */
export default function GroupsPage() {
  const {
    groups,
    setGroups,
    roles,
    users,
    menuMst,
    menuDtl,
    menuUserRole,
    setMenuUserRole,
    currentUser,
  } = useMockStore();
  const readOnly = !useScreenPermission().save;
  const myGrpCd = currentUser?.grpCd ?? null;
  /** 롤 목록 (정렬순서). 검색 조건 콤보에는 미사용 롤도 나온다 (R-031) */
  const sortedRoles = useMemo(
    () =>
      [...roles].sort(
        (a, b) => (a.sortOrd ?? 0) - (b.sortOrd ?? 0) || a.roleCd.localeCompare(b.roleCd),
      ),
    [roles],
  );

  const masterRef = useRef<AgGridReact<MstRow>>(null);
  const detailRef = useRef<AgGridReact<PermRow>>(null);

  const [keyword, setKeyword] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [masterMessage, setMasterMessage] = useState<GridMessage | null>(null);
  const [detailMessage, setDetailMessage] = useState<GridMessage | null>(null);
  const [selectedRowId, setSelectedRowId] = useState<string | null>(null);

  const master = useEditableRows<UserGrp>(emptyGrp, () => groups);
  const detail = useEditableRows<PermLine>(emptyPerm);
  useUnsavedChangesGuard(master.hasChanges || detail.hasChanges);

  const selectedGrp = master.rows.find((r) => r._rowId === selectedRowId) ?? null;
  /** 아래 grid 의 그룹: 저장된 그룹만 (저장소 값 기준) */
  const savedSelectedGrp =
    selectedGrp && selectedGrp._status !== "신규"
      ? (groups.find((g) => g.grpCd === selectedGrp.grpCd) ?? null)
      : null;
  const selectedIsTopLevel =
    !!savedSelectedGrp &&
    roles.find((r) => r.roleCd === savedSelectedGrp.roleCd)?.roleLvl === TOP_ROLE_LEVEL;
  const detailHint = !selectedGrp
    ? undefined
    : selectedGrp._status === "신규"
      ? SAVE_GROUP_FIRST
      : selectedIsTopLevel
        ? TOP_LEVEL_LOCKED
        : undefined;

  /**
   * 고른 그룹의 아래 grid 행: 대메뉴·소메뉴 모두 "사용"인 소메뉴 전체 (대메뉴 정렬순서 → 소메뉴 정렬순서).
   * 좌측 메뉴에 나올 수 있는 화면과 같은 범위 (D-029)
   */
  const buildPermLines = useCallback(
    (grpCd: string): PermLine[] => {
      const mstOrd = new Map(menuMst.map((m) => [m.menuCd, m]));
      return menuDtl
        .filter((d) => d.useYn && !!mstOrd.get(d.menuCd)?.useYn)
        .sort((a, b) => {
          const ma = mstOrd.get(a.menuCd);
          const mb = mstOrd.get(b.menuCd);
          return (
            (ma?.sortOrd ?? 0) - (mb?.sortOrd ?? 0) ||
            a.menuCd.localeCompare(b.menuCd) ||
            (a.sortOrd ?? 0) - (b.sortOrd ?? 0) ||
            a.menuDtlCd.localeCompare(b.menuDtlCd)
          );
        })
        .map((d) => {
          const p = menuUserRole.find(
            (r) => r.grpCd === grpCd && r.menuCd === d.menuCd && r.menuDtlCd === d.menuDtlCd,
          );
          return {
            menuCd: d.menuCd,
            menuDtlCd: d.menuDtlCd,
            menuNm: mstOrd.get(d.menuCd)?.menuNm ?? d.menuCd,
            menuDtlNm: d.menuDtlNm,
            menuUrl: d.menuUrl,
            readYn: !!p?.readYn,
            saveYn: !!p?.readYn && !!p?.saveYn,
          };
        });
    },
    [menuMst, menuDtl, menuUserRole],
  );

  // ---------- 컬럼 ----------
  const masterColumns = useMemo<ColDef<MstRow>[]>(() => {
    const roleName = (p: ValueFormatterParams) =>
      roles.find((r) => r.roleCd === p.value)?.roleNm ?? (p.value as string) ?? "";
    const activeRoles = sortedRoles.filter((r) => r.useYn);
    return readOnlyColumns<UserGrp>(
      [
        statusColumn<UserGrp>(),
        textColumn<UserGrp>("그룹코드", "grpCd", 50, {
          width: 160,
          editable: editableFor<UserGrp>("grpCd"),
        }),
        textColumn<UserGrp>("그룹명", "grpNm", 100, { flex: 1, minWidth: 160 }),
        {
          headerName: "롤",
          field: "roleCd",
          width: 150,
          cellEditor: "agSelectCellEditor",
          // 사용여부가 "사용"인 롤만 고를 수 있다
          cellEditorParams: { values: activeRoles.map((r) => r.roleCd) },
          valueFormatter: roleName,
          // 본인 그룹의 롤은 바꿀 수 없다 (D-028)
          editable: (p: EditableCallbackParams<MstRow>) =>
            editableFor<UserGrp>()(p) && !(p.data?._status !== "신규" && p.data?.grpCd === myGrpCd),
        },
        sortOrderColumn<UserGrp>(),
        {
          ...usageColumn<UserGrp>(),
          // 본인 그룹은 미사용으로 바꿀 수 없다 (D-029)
          editable: (p: EditableCallbackParams<MstRow>) =>
            editableFor<UserGrp>()(p) && !(p.data?._status !== "신규" && p.data?.grpCd === myGrpCd),
        },
        textColumn<UserGrp>("비고", "rmk", 500, { flex: 1.5, minWidth: 180 }),
      ],
      readOnly,
    );
  }, [roles, sortedRoles, myGrpCd, readOnly]);

  const detailColumns = useMemo<ColDef<PermRow>[]>(() => {
    const checkEditable = !readOnly && !selectedIsTopLevel;
    const check = (headerName: string, field: "readYn" | "saveYn"): ColDef<PermRow> => ({
      headerName,
      field,
      width: 90,
      cellDataType: "boolean",
      editable: checkEditable,
      sortable: false,
    });
    return [
      statusColumn<PermLine>(),
      { headerName: "대메뉴", field: "menuNm", width: 160, editable: false },
      { headerName: "화면(소메뉴)", field: "menuDtlNm", flex: 1, minWidth: 160, editable: false },
      { headerName: "경로", field: "menuUrl", flex: 1, minWidth: 160, editable: false },
      check("조회", "readYn"),
      check("저장", "saveYn"),
    ];
  }, [readOnly, selectedIsTopLevel]);

  const masterRowClassRules = useMemo(
    () => errorRowClassRules<UserGrp>(master.errorRowIds),
    [master.errorRowIds],
  );
  const detailRowClassRules = useMemo(
    () => errorRowClassRules<PermLine>(detail.errorRowIds),
    [detail.errorRowIds],
  );
  useEffect(() => {
    masterRef.current?.api?.redrawRows();
  }, [masterRowClassRules]);
  useEffect(() => {
    detailRef.current?.api?.redrawRows();
  }, [detailRowClassRules]);

  const loadDetailsFor = useCallback(
    (g: MstRow | null) => {
      if (!g || g._status === "신규") detail.load([]);
      else detail.load(buildPermLines(g.grpCd));
      setDetailMessage(null);
    },
    [detail, buildPermLines],
  );

  // ---------- 위 grid 선택 ----------
  const handleMasterSelectionChanged = useCallback(
    (e: SelectionChangedEvent<MstRow>) => {
      if (e.source === "api") return;
      const selected = e.api.getSelectedRows()[0] ?? null;
      const nextId = selected?._rowId ?? null;
      if (nextId === selectedRowId) return;

      if (detail.hasChanges && !window.confirm(UNSAVED_MOVE_CONFIRM)) {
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
    master.load(filterGrp(groups, keyword, roleFilter));
    detail.load([]);
    setSelectedRowId(null);
    setMasterMessage(null);
    setDetailMessage(null);
  }, [master, detail, groups, keyword, roleFilter]);

  /** 저장된 그룹을 삭제할 수 없는 이유 (없으면 null) */
  const deleteBlockedReason = useCallback(
    (grpCd: string): string | null => {
      if (grpCd === myGrpCd) return GRP_IS_MINE;
      if (grpCd === DEFAULT_GRP_CD) return GRP_IS_DEFAULT;
      if (users.some((u) => u.grpCd === grpCd)) return GRP_HAS_USERS;
      return null;
    },
    [myGrpCd, users],
  );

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
    const reason = selected._status === "신규" ? null : deleteBlockedReason(selected.grpCd);
    if (reason) {
      setMasterMessage({ type: "error", text: reason });
      return;
    }
    master.markDeleted(selected._rowId);
    if (selected._status === "신규" && selected._rowId === selectedRowId) {
      setSelectedRowId(null);
      detail.load([]);
    }
    setMasterMessage(null);
    master.setErrorRowIds(new Set());
  }, [master, detail, selectedRowId, deleteBlockedReason]);

  const handleMasterSave = useCallback(() => {
    const api = masterRef.current?.api;
    const rows = master.rows;
    if (!master.hasChanges) {
      setMasterMessage({ type: "info", text: "저장할 변경 사항이 없습니다." });
      return;
    }
    const savedInGrid = new Set(rows.filter((r) => r._status !== "신규").map((r) => r.grpCd));
    const existingKeys = new Set(groups.map((g) => g.grpCd).filter((k) => !savedInGrid.has(k)));
    const issues: ValidationIssue[] = validateCodeRows(rows, {
      keyField: "grpCd",
      keyLabel: "그룹코드",
      nameField: "grpNm",
      nameLabel: "그룹명",
      hasSortOrder: true,
      existingKeys,
    });
    for (const r of rows) {
      if (r._status === "신규" || r._status === "수정") {
        if (!trimText(r.roleCd)) issues.push({ rowId: r._rowId, message: "롤은 필수입니다." });
      }
      if (r._status === "수정" && r.grpCd === myGrpCd) {
        const saved = groups.find((g) => g.grpCd === r.grpCd);
        if (saved && saved.roleCd !== r.roleCd) {
          issues.push({ rowId: r._rowId, message: "본인 그룹의 롤은 바꿀 수 없습니다." });
        }
        if (!r.useYn) issues.push({ rowId: r._rowId, message: SELF_GRP_UNUSED });
      }
      if (r._status === "삭제") {
        const reason = deleteBlockedReason(r.grpCd);
        if (reason) issues.push({ rowId: r._rowId, message: reason });
      }
    }
    if (issues.length > 0) {
      master.setErrorRowIds(new Set(issues.map((i) => i.rowId)));
      setMasterMessage({
        type: "error",
        text: "입력 오류가 있어 저장하지 않았습니다. 아래 행을 확인하세요.",
        details: describeIssues(api, rows, issues, "grpCd", "그룹코드"),
      });
      return;
    }

    const now = new Date().toISOString();
    let added = 0;
    let modified = 0;
    let deleted = 0;
    const deletedKeys = new Set<string>();
    const modifiedByKey = new Map<string, UserGrp>();
    const newGrp: UserGrp[] = [];
    const nextRows: MstRow[] = [];
    let selectedDeleted = false;
    let selectedNowSaved: MstRow | null = null;

    for (const r of rows) {
      if (r._status === "삭제") {
        deletedKeys.add(r.grpCd);
        deleted += 1;
        if (r._rowId === selectedRowId) selectedDeleted = true;
        continue;
      }
      if (r._status === "") {
        nextRows.push(r);
        continue;
      }
      const clean: UserGrp = {
        ...stripRow(r),
        grpCd: trimText(r.grpCd),
        grpNm: trimText(r.grpNm),
        rmk: r.rmk ?? "",
        updDt: now,
        regDt: r._status === "신규" ? now : r.regDt,
      };
      if (r._status === "신규") {
        newGrp.push(clean);
        added += 1;
      } else {
        modifiedByKey.set(clean.grpCd, clean);
        modified += 1;
      }
      const saved: MstRow = { ...clean, _rowId: r._rowId, _status: "" };
      if (r._status === "신규" && r._rowId === selectedRowId) selectedNowSaved = saved;
      nextRows.push(saved);
    }

    setGroups([
      ...groups
        .filter((g) => !deletedKeys.has(g.grpCd))
        .map((g) => modifiedByKey.get(g.grpCd) ?? g),
      ...newGrp,
    ]);
    // 그룹을 삭제하면 그 그룹의 화면 권한도 지운다 (ON DELETE CASCADE)
    if (deletedKeys.size > 0) {
      setMenuUserRole(menuUserRole.filter((p) => !deletedKeys.has(p.grpCd)));
    }
    master.setRows(nextRows);
    master.setErrorRowIds(new Set());
    if (selectedDeleted) {
      setSelectedRowId(null);
      detail.load([]);
      setDetailMessage(null);
    } else if (selectedNowSaved) {
      // 고른 신규 그룹이 저장되었으므로 화면 권한을 보여준다
      loadDetailsFor(selectedNowSaved);
    }
    setMasterMessage({
      type: "info",
      text: `저장했습니다. (신규 ${added}건, 수정 ${modified}건, 삭제 ${deleted}건)`,
    });
  }, [
    master,
    detail,
    groups,
    setGroups,
    menuUserRole,
    setMenuUserRole,
    selectedRowId,
    myGrpCd,
    deleteBlockedReason,
    loadDetailsFor,
  ]);

  // ---------- 아래 grid 체크·저장 ----------
  const isSelfGrpAdminOff = useCallback(
    (line: PermLine) =>
      savedSelectedGrp?.grpCd === myGrpCd && line.menuUrl === GROUP_ADMIN_URL && !line.saveYn,
    [savedSelectedGrp, myGrpCd],
  );

  /** 저장을 켜면 조회도 켜고, 조회를 끄면 저장도 끈다. 바꾼 행은 "수정" */
  const handleDetailCellChanged = useCallback(
    (e: CellValueChangedEvent<PermRow>) => {
      const row = e.data;
      const field = e.colDef.field as "readYn" | "saveYn" | undefined;
      if (!row || (field !== "readYn" && field !== "saveYn")) return;
      let readYn = !!row.readYn;
      let saveYn = !!row.saveYn;
      if (field === "saveYn" && saveYn) readYn = true;
      if (field === "readYn" && !readYn) saveYn = false;
      const next: PermRow = { ...row, readYn, saveYn, _status: "수정" };
      if (isSelfGrpAdminOff(next)) {
        // 되돌린다 (grid 가 바꾼 값을 원래대로)
        detail.setRows((prev) =>
          prev.map((r) => (r._rowId === row._rowId ? { ...row, [field]: e.oldValue } : r)),
        );
        setDetailMessage({ type: "error", text: SELF_GRP_ADMIN_SAVE });
        return;
      }
      detail.setRows((prev) => prev.map((r) => (r._rowId === row._rowId ? next : r)));
      setDetailMessage(null);
    },
    [detail, isSelfGrpAdminOff],
  );

  const handleDetailSave = useCallback(() => {
    const api = detailRef.current?.api;
    const rows = detail.rows;
    if (!detail.hasChanges) {
      setDetailMessage({ type: "info", text: "저장할 변경 사항이 없습니다." });
      return;
    }
    if (!savedSelectedGrp) {
      setDetailMessage({ type: "error", text: SAVE_GROUP_FIRST });
      return;
    }
    const issues: ValidationIssue[] = rows
      .filter((r) => r._status === "수정" && isSelfGrpAdminOff(r))
      .map((r) => ({ rowId: r._rowId, message: SELF_GRP_ADMIN_SAVE }));
    if (issues.length > 0) {
      detail.setErrorRowIds(new Set(issues.map((i) => i.rowId)));
      setDetailMessage({
        type: "error",
        text: "입력 오류가 있어 저장하지 않았습니다. 아래 행을 확인하세요.",
        details: describeIssues(api, rows, issues, "menuDtlNm", "화면"),
      });
      return;
    }

    const grpCd = savedSelectedGrp.grpCd;
    const now = new Date().toISOString();
    const changed = rows.filter((r) => r._status === "수정");
    const keyOf = (menuCd: string, menuDtlCd: string) => `${menuCd}/${menuDtlCd}`;
    const changedByKey = new Map(changed.map((r) => [keyOf(r.menuCd, r.menuDtlCd), r]));

    const next: MenuUserRole[] = menuUserRole.map((p) => {
      if (p.grpCd !== grpCd) return p;
      const c = changedByKey.get(keyOf(p.menuCd, p.menuDtlCd));
      if (!c) return p;
      changedByKey.delete(keyOf(p.menuCd, p.menuDtlCd));
      return { ...p, readYn: c.readYn, saveYn: c.readYn && c.saveYn, updDt: now };
    });
    for (const c of changedByKey.values()) {
      next.push({
        grpCd,
        menuCd: c.menuCd,
        menuDtlCd: c.menuDtlCd,
        readYn: c.readYn,
        saveYn: c.readYn && c.saveYn,
        regDt: now,
        updDt: now,
      });
    }
    setMenuUserRole(next);
    detail.setRows(rows.map((r) => (r._status === "" ? r : { ...r, _status: "" })));
    detail.setErrorRowIds(new Set());
    setDetailMessage({ type: "info", text: `저장했습니다. (수정 ${changed.length}건)` });
  }, [detail, savedSelectedGrp, menuUserRole, setMenuUserRole, isSelfGrpAdminOff]);

  return (
    <>
      <PageTitle>그룹 관리</PageTitle>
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
        <label className={styles.searchLabel} htmlFor="roleFilter">
          롤
        </label>
        <select
          id="roleFilter"
          className={styles.searchSelect}
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
        >
          <option value="ALL">전체</option>
          {sortedRoles.map((r) => (
            <option key={r.roleCd} value={r.roleCd}>
              {r.roleNm}
            </option>
          ))}
        </select>
        <span className={styles.spacer} />
        <button type="submit" className={styles.primaryButton}>
          조회
        </button>
      </form>

      <GridSection
        title="그룹"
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
        title={`화면 권한 : ${selectedGrp ? selectedGrp.grpNm || "(그룹명 없음)" : "선택한 그룹 없음"}`}
        hint={detailHint}
        readOnly={readOnly || selectedIsTopLevel}
        onSave={handleDetailSave}
        message={detailMessage}
        gridClassName={styles.gridDetail}
      >
        <AgGridReact<PermRow>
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
          onCellValueChanged={handleDetailCellChanged}
        />
      </GridSection>
    </>
  );
}
