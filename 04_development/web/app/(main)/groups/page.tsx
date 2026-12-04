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
  type SavePlan,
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
  DEFAULT_GRP_CD,
  GROUP_ADMIN_URL,
  GRP_HAS_USERS,
  GRP_IS_DEFAULT,
  GRP_IS_MINE,
  ROLE_REQUIRED,
  SAVE_GROUP_FIRST,
  SELF_GRP_ADMIN_SAVE,
  SELF_GRP_ROLE_CHANGE,
  SELF_GRP_UNUSED,
  TOP_LEVEL_LOCKED,
  TOP_ROLE_LEVEL,
} from "@/lib/permissionRules";
import type { GroupMenuPerm, RoleMst, RoleMstWithCount, SaveResult, UserGrp, UserGrpWithCount } from "@/lib/types";

type MstRow = EditRow<UserGrp>;
type PermRow = EditRow<GroupMenuPerm>;

const UNSAVED_MOVE_CONFIRM = "저장하지 않은 변경 사항이 있습니다. 이동할까요?";
const UNSAVED_SEARCH_CONFIRM = "저장하지 않은 변경 사항이 있습니다. 다시 조회할까요?";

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

function emptyPerm(): GroupMenuPerm {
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

/** GET /api/groups: 그룹 목록과 그룹별 소속 사용자 수. roleFilter: "ALL" 또는 롤코드 */
async function fetchGroups(
  keyword: string,
  roleFilter: string,
): Promise<{ groups: UserGrp[]; userCounts: Map<string, number> }> {
  const params = new URLSearchParams({ keyword, roleCd: roleFilter === "ALL" ? "" : roleFilter });
  const res = await apiRequest<{ items: UserGrpWithCount[] }>(`/api/groups?${params}`);
  const userCounts = new Map<string, number>();
  const groups = res.items.map(({ userCount, ...g }) => {
    userCounts.set(g.grpCd, userCount);
    return g;
  });
  return { groups, userCounts };
}

/** GET /api/roles: 롤 선택 목록 (정렬순서 → 롤코드 순, 레벨 포함) */
async function fetchRoles(): Promise<RoleMst[]> {
  const res = await apiRequest<{ items: RoleMstWithCount[] }>("/api/roles?keyword=");
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  return res.items.map(({ grpCount, ...r }) => r);
}

function permsUrl(grpCd: string): string {
  return `/api/groups/${encodeURIComponent(grpCd)}/menus`;
}

const defaultColDef: ColDef = { resizable: true, sortable: true, suppressMovable: true };
const rowSelection = { mode: "singleRow", checkboxes: false, enableClickSelection: true } as const;

/**
 * SCR-006 그룹 관리 (2-grid: user_grp - 그룹별 화면 권한 menu_user_role)
 * - 아래 grid 는 대·소메뉴 모두 "사용"인 소메뉴를 모두 보여주고 조회·저장 체크박스만 바꾼다 (행 추가·삭제 없음)
 * - 삭제 제한·본인 보호: screen-design.md SCR-006, D-028, D-029 (서버도 같은 규칙으로 거절한다)
 * - 최고 레벨 그룹은 체크 값을 잠근 채 보여주고 아래 grid [저장]을 숨긴다 (D-029)
 */
export default function GroupsPage() {
  const currentUser = useCurrentUser();
  const readOnly = !useScreenPermission().save;
  const refreshSession = useRefreshSession();
  const myGrpCd = currentUser?.grpCd ?? null;

  const masterRef = useRef<AgGridReact<MstRow>>(null);
  const detailRef = useRef<AgGridReact<PermRow>>(null);

  const [keyword, setKeyword] = useState("");
  /** 검색 조건 롤: "ALL" 또는 롤코드. 콤보에는 미사용 롤도 나온다 (R-031) */
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [masterMessage, setMasterMessage] = useState<GridMessage | null>(null);
  const [detailMessage, setDetailMessage] = useState<GridMessage | null>(null);
  const [selectedRowId, setSelectedRowId] = useState<string | null>(null);
  const [roles, setRoles] = useState<RoleMst[]>([]);
  /** 그룹별 소속 사용자 수 (사용자가 있는 그룹 삭제 막기. 서버도 다시 검사) */
  const [userCounts, setUserCounts] = useState<Map<string, number>>(new Map());
  /** 저장된 그룹의 롤 (본인 그룹 롤 변경 검사, 최고 레벨 표시는 저장된 값 기준) */
  const [savedRoleOf, setSavedRoleOf] = useState<Map<string, string>>(new Map());
  const masterSavingRef = useRef(false);
  const detailSavingRef = useRef(false);
  /** 화면 권한 조회 순번. 늦게 도착한 이전 그룹의 응답은 버린다 */
  const detailLoadSeq = useRef(0);

  const master = useEditableRows<UserGrp>(emptyGrp);
  const detail = useEditableRows<GroupMenuPerm>(emptyPerm);
  useUnsavedChangesGuard(master.hasChanges || detail.hasChanges);
  const loadMaster = master.load;

  const applyLoaded = useCallback(
    (groups: UserGrp[], counts: Map<string, number>) => {
      loadMaster(groups);
      setUserCounts(counts);
      setSavedRoleOf(new Map(groups.map((g) => [g.grpCd, g.roleCd])));
    },
    [loadMaster],
  );

  // 화면에 들어올 때마다 전체 그룹과 롤 선택 목록을 DB 에서 조회한다.
  // ref 는 개발 모드(StrictMode)에서 effect 가 두 번 실행되어 두 번 조회하는 것을 막는다.
  const initialLoadRef = useRef(false);
  useEffect(() => {
    if (initialLoadRef.current) return;
    initialLoadRef.current = true;
    Promise.all([fetchGroups("", "ALL"), fetchRoles()])
      .then(([{ groups, userCounts: counts }, rs]) => {
        setRoles(rs);
        applyLoaded(groups, counts);
      })
      .catch((e) => setMasterMessage(loadErrorToMessage(e)));
  }, [applyLoaded]);

  const selectedGrp = master.rows.find((r) => r._rowId === selectedRowId) ?? null;
  /** 아래 grid 의 그룹: 저장된 그룹만 */
  const savedSelectedGrpCd =
    selectedGrp && selectedGrp._status !== "신규" && savedRoleOf.has(selectedGrp.grpCd)
      ? selectedGrp.grpCd
      : null;
  const selectedIsTopLevel =
    !!savedSelectedGrpCd &&
    roles.find((r) => r.roleCd === savedRoleOf.get(savedSelectedGrpCd))?.roleLvl === TOP_ROLE_LEVEL;
  const detailHint = !selectedGrp
    ? undefined
    : selectedGrp._status === "신규"
      ? SAVE_GROUP_FIRST
      : selectedIsTopLevel
        ? TOP_LEVEL_LOCKED
        : undefined;

  // ---------- 컬럼 ----------
  const masterColumns = useMemo<ColDef<MstRow>[]>(() => {
    const roleName = (p: ValueFormatterParams) =>
      roles.find((r) => r.roleCd === p.value)?.roleNm ?? (p.value as string) ?? "";
    // 서버가 정렬순서 → 롤코드 순으로 준다
    const activeRoles = roles.filter((r) => r.useYn);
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
  }, [roles, myGrpCd, readOnly]);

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
      statusColumn<GroupMenuPerm>(),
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
    () => errorRowClassRules<GroupMenuPerm>(detail.errorRowIds),
    [detail.errorRowIds],
  );
  useEffect(() => {
    masterRef.current?.api?.redrawRows();
  }, [masterRowClassRules]);
  useEffect(() => {
    detailRef.current?.api?.redrawRows();
  }, [detailRowClassRules]);

  const loadDetailsFor = useCallback(
    async (g: MstRow | null) => {
      const seq = ++detailLoadSeq.current;
      detail.load([]);
      setDetailMessage(null);
      if (!g || g._status === "신규") return;
      try {
        const res = await apiRequest<{ items: GroupMenuPerm[] }>(permsUrl(g.grpCd));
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
      const [{ groups, userCounts: counts }, rs] = await Promise.all([
        fetchGroups(keyword, roleFilter),
        fetchRoles(),
      ]);
      detailLoadSeq.current += 1; // 조회 전에 요청한 화면 권한 응답은 버린다
      setRoles(rs);
      applyLoaded(groups, counts);
      detail.load([]);
      setSelectedRowId(null);
      setMasterMessage(null);
      setDetailMessage(null);
    } catch (e) {
      setMasterMessage(loadErrorToMessage(e));
    }
  }, [master.hasChanges, detail, keyword, roleFilter, applyLoaded]);

  /** 저장된 그룹을 삭제할 수 없는 이유 (없으면 null) */
  const deleteBlockedReason = useCallback(
    (grpCd: string): string | null => {
      if (grpCd === myGrpCd) return GRP_IS_MINE;
      if (grpCd === DEFAULT_GRP_CD) return GRP_IS_DEFAULT;
      if ((userCounts.get(grpCd) ?? 0) > 0) return GRP_HAS_USERS;
      return null;
    },
    [myGrpCd, userCounts],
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

  const handleMasterSave = useCallback(async () => {
    const api = masterRef.current?.api;
    const rows = master.rows;
    if (masterSavingRef.current) return;
    if (!master.hasChanges) {
      setMasterMessage({ type: "info", text: "저장할 변경 사항이 없습니다." });
      return;
    }
    // 검색 조건 때문에 grid 에 보이지 않는 그룹과의 중복은 서버가 검사한다
    const issues: ValidationIssue[] = validateCodeRows(rows, {
      keyField: "grpCd",
      keyLabel: "그룹코드",
      nameField: "grpNm",
      nameLabel: "그룹명",
      hasSortOrder: true,
      existingKeys: new Set(),
    });
    for (const r of rows) {
      if (r._status === "신규" || r._status === "수정") {
        if (!trimText(r.roleCd)) issues.push({ rowId: r._rowId, message: ROLE_REQUIRED });
      }
      if (r._status === "수정" && r.grpCd === myGrpCd) {
        const savedRole = savedRoleOf.get(r.grpCd);
        if (savedRole !== undefined && savedRole !== r.roleCd) {
          issues.push({ rowId: r._rowId, message: SELF_GRP_ROLE_CHANGE });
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
        text: VALIDATION_ERROR_TEXT,
        details: describeIssues(api, rows, issues, "grpCd", "그룹코드"),
      });
      return;
    }

    const plan = buildSavePlan(rows, "grpCd", (r) => ({
      grpCd: trimText(r.grpCd),
      grpNm: trimText(r.grpNm),
      roleCd: trimText(r.roleCd),
      sortOrd: r.sortOrd,
      useYn: r.useYn,
      rmk: r.rmk ?? "",
    }));
    const selectedDeleted = rows.some((r) => r._status === "삭제" && r._rowId === selectedRowId);
    const selectedNew = rows.find((r) => r._status === "신규" && r._rowId === selectedRowId) ?? null;
    masterSavingRef.current = true;
    try {
      const res = await apiRequest<SaveResult<UserGrp>>("/api/groups/save", {
        method: "POST",
        body: plan.payload,
      });
      const nextRows = applySaved(rows, res.saved, "grpCd");
      master.setRows(nextRows);
      master.setErrorRowIds(new Set());
      setSavedRoleOf((prev) => {
        const next = new Map(prev);
        for (const d of plan.payload.deleted) if (d.grpCd) next.delete(d.grpCd);
        for (const s of res.saved) next.set(s.grpCd, s.roleCd);
        return next;
      });
      setUserCounts((prev) => {
        const next = new Map(prev);
        for (const c of plan.payload.created) next.set(c.grpCd, 0);
        return next;
      });
      if (selectedDeleted) {
        setSelectedRowId(null);
        detailLoadSeq.current += 1;
        detail.load([]);
        setDetailMessage(null);
      } else if (selectedNew) {
        // 고른 신규 그룹이 저장되었으므로 화면 권한을 보여준다
        const savedRow = nextRows.find((r) => r._rowId === selectedNew._rowId) ?? null;
        void loadDetailsFor(savedRow);
      }
      const { created, updated, deleted } = res.counts;
      setMasterMessage({
        type: "info",
        text: `저장했습니다. (신규 ${created}건, 수정 ${updated}건, 삭제 ${deleted}건)`,
      });
      // 본인 그룹명 등이 바뀌었을 수 있으므로 헤더·메뉴를 DB 값으로 맞춘다
      void refreshSession();
    } catch (e) {
      const err = saveErrorToMessage(e, plan, api, rows, "grpCd", "그룹코드");
      if (err) {
        master.setErrorRowIds(new Set(err.issues.map((i) => i.rowId)));
        setMasterMessage(err.message);
      }
    } finally {
      masterSavingRef.current = false;
    }
  }, [master, detail, selectedRowId, myGrpCd, savedRoleOf, deleteBlockedReason, loadDetailsFor, refreshSession]);

  // ---------- 아래 grid 체크·저장 ----------
  const isSelfGrpAdminOff = useCallback(
    (line: GroupMenuPerm) =>
      savedSelectedGrpCd !== null &&
      savedSelectedGrpCd === myGrpCd &&
      line.menuUrl === GROUP_ADMIN_URL &&
      !line.saveYn,
    [savedSelectedGrpCd, myGrpCd],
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

  const handleDetailSave = useCallback(async () => {
    const api = detailRef.current?.api;
    const rows = detail.rows;
    if (detailSavingRef.current) return;
    if (!detail.hasChanges) {
      setDetailMessage({ type: "info", text: "저장할 변경 사항이 없습니다." });
      return;
    }
    if (!savedSelectedGrpCd) {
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
        text: VALIDATION_ERROR_TEXT,
        details: describeIssues(api, rows, issues, "menuDtlNm", "화면"),
      });
      return;
    }

    const changed = rows.filter((r) => r._status === "수정");
    const plan: SavePlan<unknown> = {
      payload: {
        created: [],
        updated: changed.map((r) => ({
          menuCd: r.menuCd,
          menuDtlCd: r.menuDtlCd,
          readYn: r.readYn,
          saveYn: r.readYn && r.saveYn,
        })),
        deleted: [],
      },
      rowIds: { created: [], updated: changed.map((r) => r._rowId), deleted: [] },
    };
    detailSavingRef.current = true;
    try {
      const res = await apiRequest<SaveResult<never>>(`${permsUrl(savedSelectedGrpCd)}/save`, {
        method: "POST",
        body: { updated: plan.payload.updated },
      });
      detail.setRows(rows.map((r) => (r._status === "" ? r : { ...r, _status: "" })));
      detail.setErrorRowIds(new Set());
      setDetailMessage({ type: "info", text: `저장했습니다. (수정 ${res.counts.updated}건)` });
      // 본인 그룹의 권한이 바뀌었으면 좌측 메뉴와 화면 권한이 바로 바뀐다
      void refreshSession();
    } catch (e) {
      const err = saveErrorToMessage(e, plan, api, rows, "menuDtlNm", "화면");
      if (err) {
        detail.setErrorRowIds(new Set(err.issues.map((i) => i.rowId)));
        setDetailMessage(err.message);
      }
    } finally {
      detailSavingRef.current = false;
    }
  }, [detail, savedSelectedGrpCd, isSelfGrpAdminOff, refreshSession]);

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
          {roles.map((r) => (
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
