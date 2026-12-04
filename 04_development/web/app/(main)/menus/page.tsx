"use client";

import { AgGridReact } from "ag-grid-react";
import type { ColDef, EditableCallbackParams, SelectionChangedEvent } from "ag-grid-community";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRefreshSession, useScreenPermission, useUnsavedChangesGuard } from "@/components/AppShell";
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
  CORE_DTL_DELETE,
  CORE_DTL_UNUSED,
  CORE_DTL_URL,
  CORE_MENU_URLS,
  CORE_MST_UNUSED,
  MENU_HAS_DTL,
  URL_MAX_LENGTH,
  menuUrlDuplicated,
  menuUrlIssues,
} from "@/lib/permissionRules";
import type { MenuDtl, MenuMst, MenuMstWithCount, SaveResult } from "@/lib/types";

type MstRow = EditRow<MenuMst>;
type DtlRow = EditRow<MenuDtl>;

const UNSAVED_MOVE_CONFIRM = "저장하지 않은 변경 사항이 있습니다. 이동할까요?";
const UNSAVED_SEARCH_CONFIRM = "저장하지 않은 변경 사항이 있습니다. 다시 조회할까요?";

function emptyMst(): MenuMst {
  return { menuCd: "", menuNm: "", sortOrd: 0, useYn: true, regDt: "", updDt: "" };
}

function emptyDtl(): MenuDtl {
  return {
    menuCd: "",
    menuDtlCd: "",
    menuDtlNm: "",
    menuUrl: "",
    sortOrd: 0,
    useYn: true,
    regDt: "",
    updDt: "",
  };
}

interface MstInfo {
  dtlCount: number;
  hasCoreDtl: boolean;
}

/** GET /api/menus: 대메뉴 목록과 대메뉴별 소메뉴 수·핵심 화면 소메뉴 여부 */
async function fetchMst(keyword: string): Promise<{ mst: MenuMst[]; info: Map<string, MstInfo> }> {
  const res = await apiRequest<{ items: MenuMstWithCount[] }>(`/api/menus?${new URLSearchParams({ keyword })}`);
  const info = new Map<string, MstInfo>();
  const mst = res.items.map(({ dtlCount, hasCoreDtl, ...m }) => {
    info.set(m.menuCd, { dtlCount, hasCoreDtl });
    return m;
  });
  return { mst, info };
}

function detailsUrl(menuCd: string): string {
  return `/api/menus/${encodeURIComponent(menuCd)}/details`;
}

const defaultColDef: ColDef = { resizable: true, sortable: true, suppressMovable: true };
const rowSelection = { mode: "singleRow", checkboxes: false, enableClickSelection: true } as const;

/**
 * SCR-008 메뉴 관리 (2-grid, 마스터-디테일: menu_mst - menu_dtl)
 * - 마스터-디테일 동작은 SCR-005 코드 관리와 같다
 * - 경로(URL): 필수, "/" 로 시작, 전체 소메뉴에서 중복 불가, 최대 200자
 * - 소메뉴가 남은 대메뉴는 삭제 불가. 소메뉴를 삭제하면 그 화면 권한도 지운다 (DB ON DELETE CASCADE)
 * - 핵심 화면 보호 (D-029): 그룹 관리·메뉴 관리 소메뉴는 삭제·경로 변경·미사용 불가,
 *   속한 대메뉴도 미사용 불가. 저장된 경로로 찾는다 (경로를 못 바꾸므로 보호가 유지된다). 서버도 같은 규칙으로 거절한다
 */
export default function MenusPage() {
  const readOnly = !useScreenPermission().save;
  const refreshSession = useRefreshSession();
  const masterRef = useRef<AgGridReact<MstRow>>(null);
  const detailRef = useRef<AgGridReact<DtlRow>>(null);

  const [keyword, setKeyword] = useState("");
  const [masterMessage, setMasterMessage] = useState<GridMessage | null>(null);
  const [detailMessage, setDetailMessage] = useState<GridMessage | null>(null);
  const [selectedRowId, setSelectedRowId] = useState<string | null>(null);
  /** 대메뉴별 저장된 소메뉴 수와 핵심 화면 소메뉴 여부 (서버도 다시 검사) */
  const [mstInfo, setMstInfo] = useState<Map<string, MstInfo>>(new Map());
  /** 아래 grid 에 조회한 대메뉴의 저장된 소메뉴 경로 (소메뉴코드 → 경로). 핵심 화면 판단용 */
  const [savedUrls, setSavedUrls] = useState<Map<string, string>>(new Map());
  const masterSavingRef = useRef(false);
  const detailSavingRef = useRef(false);
  /** 소메뉴 조회 순번. 늦게 도착한 이전 대메뉴의 응답은 버린다 */
  const detailLoadSeq = useRef(0);

  const master = useEditableRows<MenuMst>(emptyMst);
  const detail = useEditableRows<MenuDtl>(emptyDtl);
  useUnsavedChangesGuard(master.hasChanges || detail.hasChanges);
  const loadMaster = master.load;

  // 화면에 들어올 때마다 전체 대메뉴를 DB 에서 조회한다.
  // ref 는 개발 모드(StrictMode)에서 effect 가 두 번 실행되어 두 번 조회하는 것을 막는다.
  const initialLoadRef = useRef(false);
  useEffect(() => {
    if (initialLoadRef.current) return;
    initialLoadRef.current = true;
    fetchMst("")
      .then(({ mst, info }) => {
        loadMaster(mst);
        setMstInfo(info);
      })
      .catch((e) => setMasterMessage(loadErrorToMessage(e)));
  }, [loadMaster]);

  /** 저장된 소메뉴가 핵심 화면(그룹 관리·메뉴 관리)인지 */
  const isCoreDtlRow = useCallback(
    (r: DtlRow | undefined) =>
      !!r && r._status !== "신규" && CORE_MENU_URLS.includes(savedUrls.get(r.menuDtlCd) ?? ""),
    [savedUrls],
  );
  /** 저장된 대메뉴에 핵심 화면 소메뉴가 있는지 */
  const hasCoreDtl = useCallback((menuCd: string) => !!mstInfo.get(menuCd)?.hasCoreDtl, [mstInfo]);

  const selectedMst = master.rows.find((r) => r._rowId === selectedRowId) ?? null;
  const detailAddBlockedReason = !selectedMst
    ? "대메뉴를 먼저 선택하세요."
    : selectedMst._status === "신규"
      ? "선택한 대메뉴를 먼저 저장하세요."
      : null;

  // ---------- 컬럼 ----------
  const masterColumns = useMemo<ColDef<MstRow>[]>(
    () =>
      readOnlyColumns<MenuMst>(
        [
          statusColumn<MenuMst>(),
          textColumn<MenuMst>("메뉴코드", "menuCd", 50, {
            width: 180,
            editable: editableFor<MenuMst>("menuCd"),
          }),
          textColumn<MenuMst>("대메뉴명", "menuNm", 100, { flex: 1, minWidth: 180 }),
          sortOrderColumn<MenuMst>(),
          {
            ...usageColumn<MenuMst>(),
            // 핵심 화면 소메뉴가 속한 대메뉴는 미사용으로 바꿀 수 없다 (D-029)
            editable: (p: EditableCallbackParams<MstRow>) =>
              editableFor<MenuMst>()(p) && !(p.data?._status !== "신규" && hasCoreDtl(p.data?.menuCd ?? "")),
          },
        ],
        readOnly,
      ),
    [readOnly, hasCoreDtl],
  );

  const detailColumns = useMemo<ColDef<DtlRow>[]>(
    () =>
      readOnlyColumns<MenuDtl>(
        [
          statusColumn<MenuDtl>(),
          textColumn<MenuDtl>("소메뉴코드", "menuDtlCd", 50, {
            width: 160,
            editable: editableFor<MenuDtl>("menuDtlCd"),
          }),
          textColumn<MenuDtl>("소메뉴명", "menuDtlNm", 100, { flex: 1, minWidth: 160 }),
          textColumn<MenuDtl>("경로(URL)", "menuUrl", URL_MAX_LENGTH, {
            flex: 1,
            minWidth: 180,
            // 핵심 화면 소메뉴는 경로를 바꿀 수 없다 (D-029)
            editable: (p: EditableCallbackParams<DtlRow>) => editableFor<MenuDtl>()(p) && !isCoreDtlRow(p.data),
          }),
          sortOrderColumn<MenuDtl>(),
          {
            ...usageColumn<MenuDtl>(),
            // 핵심 화면 소메뉴는 미사용으로 바꿀 수 없다 (D-029)
            editable: (p: EditableCallbackParams<DtlRow>) => editableFor<MenuDtl>()(p) && !isCoreDtlRow(p.data),
          },
        ],
        readOnly,
      ),
    [readOnly, isCoreDtlRow],
  );

  const masterRowClassRules = useMemo(
    () => errorRowClassRules<MenuMst>(master.errorRowIds),
    [master.errorRowIds],
  );
  const detailRowClassRules = useMemo(
    () => errorRowClassRules<MenuDtl>(detail.errorRowIds),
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
      setSavedUrls(new Map());
      setDetailMessage(null);
      if (!m || m._status === "신규") return;
      try {
        const res = await apiRequest<{ items: MenuDtl[] }>(detailsUrl(m.menuCd));
        if (seq !== detailLoadSeq.current) return;
        detail.load(res.items);
        setSavedUrls(new Map(res.items.map((d) => [d.menuDtlCd, d.menuUrl])));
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
      const { mst, info } = await fetchMst(keyword);
      detailLoadSeq.current += 1; // 조회 전에 요청한 소메뉴 응답은 버린다
      master.load(mst);
      setMstInfo(info);
      detail.load([]);
      setSavedUrls(new Map());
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
    if (selected._status !== "신규" && (mstInfo.get(selected.menuCd)?.dtlCount ?? 0) > 0) {
      setMasterMessage({ type: "error", text: MENU_HAS_DTL });
      return;
    }
    master.markDeleted(selected._rowId);
    if (selected._status === "신규" && selected._rowId === selectedRowId) {
      setSelectedRowId(null);
      detail.load([]);
    }
    setMasterMessage(null);
    master.setErrorRowIds(new Set());
  }, [master, detail, mstInfo, selectedRowId]);

  const handleMasterSave = useCallback(async () => {
    const api = masterRef.current?.api;
    const rows = master.rows;
    if (masterSavingRef.current) return;
    if (!master.hasChanges) {
      setMasterMessage({ type: "info", text: "저장할 변경 사항이 없습니다." });
      return;
    }
    // 검색 조건 때문에 grid 에 보이지 않는 대메뉴와의 중복은 서버가 검사한다
    const issues: ValidationIssue[] = validateCodeRows(rows, {
      keyField: "menuCd",
      keyLabel: "메뉴코드",
      nameField: "menuNm",
      nameLabel: "대메뉴명",
      hasSortOrder: true,
      existingKeys: new Set(),
    });
    for (const r of rows) {
      if (r._status === "삭제" && (mstInfo.get(r.menuCd)?.dtlCount ?? 0) > 0) {
        issues.push({ rowId: r._rowId, message: MENU_HAS_DTL });
      }
      if (r._status === "수정" && !r.useYn && hasCoreDtl(r.menuCd)) {
        issues.push({ rowId: r._rowId, message: CORE_MST_UNUSED });
      }
    }
    if (issues.length > 0) {
      master.setErrorRowIds(new Set(issues.map((i) => i.rowId)));
      setMasterMessage({
        type: "error",
        text: VALIDATION_ERROR_TEXT,
        details: describeIssues(api, rows, issues, "menuCd", "메뉴코드"),
      });
      return;
    }

    const plan = buildSavePlan(rows, "menuCd", (r) => ({
      menuCd: trimText(r.menuCd),
      menuNm: trimText(r.menuNm),
      sortOrd: r.sortOrd,
      useYn: r.useYn,
    }));
    const selectedDeleted = rows.some((r) => r._status === "삭제" && r._rowId === selectedRowId);
    masterSavingRef.current = true;
    try {
      const res = await apiRequest<SaveResult<MenuMst>>("/api/menus/save", {
        method: "POST",
        body: plan.payload,
      });
      master.setRows(applySaved(rows, res.saved, "menuCd"));
      master.setErrorRowIds(new Set());
      setMstInfo((prev) => {
        const next = new Map(prev);
        for (const d of plan.payload.deleted) if (d.menuCd) next.delete(d.menuCd);
        for (const c of plan.payload.created) next.set(c.menuCd, { dtlCount: 0, hasCoreDtl: false });
        return next;
      });
      if (selectedDeleted) {
        setSelectedRowId(null);
        detailLoadSeq.current += 1;
        detail.load([]);
        setSavedUrls(new Map());
        setDetailMessage(null);
      }
      const { created, updated, deleted } = res.counts;
      setMasterMessage({
        type: "info",
        text: `저장했습니다. (신규 ${created}건, 수정 ${updated}건, 삭제 ${deleted}건)`,
      });
      // 대메뉴 이름·정렬·사용여부가 바뀌면 좌측 메뉴가 바뀐다
      void refreshSession();
    } catch (e) {
      const err = saveErrorToMessage(e, plan, api, rows, "menuCd", "메뉴코드");
      if (err) {
        master.setErrorRowIds(new Set(err.issues.map((i) => i.rowId)));
        setMasterMessage(err.message);
      }
    } finally {
      masterSavingRef.current = false;
    }
  }, [master, detail, mstInfo, selectedRowId, hasCoreDtl, refreshSession]);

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
    if (selected._status !== "신규" && isCoreDtlRow(selected)) {
      setDetailMessage({ type: "error", text: CORE_DTL_DELETE });
      return;
    }
    detail.markDeleted(selected._rowId);
    setDetailMessage(null);
    detail.setErrorRowIds(new Set());
  }, [detail, isCoreDtlRow]);

  const handleDetailSave = useCallback(async () => {
    const api = detailRef.current?.api;
    const rows = detail.rows;
    if (detailSavingRef.current) return;
    if (!detail.hasChanges) {
      setDetailMessage({ type: "info", text: "저장할 변경 사항이 없습니다." });
      return;
    }
    if (!selectedMst || selectedMst._status === "신규") {
      setDetailMessage({ type: "error", text: "저장된 대메뉴를 선택하세요." });
      return;
    }
    const menuCd = selectedMst.menuCd;
    // 아래 grid 는 고른 대메뉴의 소메뉴를 모두 보여주므로 grid 안에서 중복을 검사한다 (서버도 다시 검사)
    const issues = validateCodeRows(rows, {
      keyField: "menuDtlCd",
      keyLabel: "소메뉴코드",
      nameField: "menuDtlNm",
      nameLabel: "소메뉴명",
      hasSortOrder: true,
      existingKeys: new Set(),
    });

    // 경로(URL): 필수, "/" 로 시작, 최대 200자, 전체 소메뉴에서 중복 불가
    // (다른 대메뉴의 소메뉴와의 중복은 서버가 검사해 알려준다)
    const active = rows.filter((r) => r._status !== "삭제");
    const urlCount = new Map<string, number>();
    for (const r of active) {
      const u = trimText(r.menuUrl);
      if (u) urlCount.set(u, (urlCount.get(u) ?? 0) + 1);
    }
    for (const r of active) {
      if (r._status === "") continue;
      const u = trimText(r.menuUrl);
      for (const message of menuUrlIssues(u)) issues.push({ rowId: r._rowId, message });
      if (u && (urlCount.get(u) ?? 0) > 1) issues.push({ rowId: r._rowId, message: menuUrlDuplicated(u) });
    }

    // 핵심 화면 보호 (D-029)
    for (const r of rows) {
      if (r._status === "신규" || !isCoreDtlRow(r)) continue;
      if (r._status === "삭제") issues.push({ rowId: r._rowId, message: CORE_DTL_DELETE });
      if (r._status === "수정" && trimText(r.menuUrl) !== savedUrls.get(r.menuDtlCd))
        issues.push({ rowId: r._rowId, message: CORE_DTL_URL });
      if (r._status === "수정" && !r.useYn) issues.push({ rowId: r._rowId, message: CORE_DTL_UNUSED });
    }

    if (issues.length > 0) {
      detail.setErrorRowIds(new Set(issues.map((i) => i.rowId)));
      setDetailMessage({
        type: "error",
        text: VALIDATION_ERROR_TEXT,
        details: describeIssues(api, rows, issues, "menuDtlCd", "소메뉴코드"),
      });
      return;
    }

    const plan = buildSavePlan(rows, "menuDtlCd", (r) => ({
      menuDtlCd: trimText(r.menuDtlCd),
      menuDtlNm: trimText(r.menuDtlNm),
      menuUrl: trimText(r.menuUrl),
      sortOrd: r.sortOrd,
      useYn: r.useYn,
    }));
    detailSavingRef.current = true;
    try {
      const res = await apiRequest<SaveResult<MenuDtl>>(`${detailsUrl(menuCd)}/save`, {
        method: "POST",
        body: plan.payload,
      });
      const nextRows = applySaved(rows, res.saved, "menuDtlCd");
      detail.setRows(nextRows);
      detail.setErrorRowIds(new Set());
      setSavedUrls(new Map(nextRows.map((d) => [d.menuDtlCd, d.menuUrl])));
      setMstInfo((prev) => {
        const next = new Map(prev);
        const cur = next.get(menuCd);
        next.set(menuCd, { dtlCount: nextRows.length, hasCoreDtl: cur?.hasCoreDtl ?? false });
        return next;
      });
      const { created, updated, deleted } = res.counts;
      setDetailMessage({
        type: "info",
        text: `저장했습니다. (신규 ${created}건, 수정 ${updated}건, 삭제 ${deleted}건)`,
      });
      // 소메뉴 이름·경로·정렬·사용여부가 바뀌면 좌측 메뉴가 바뀐다
      void refreshSession();
    } catch (e) {
      const err = saveErrorToMessage(e, plan, api, rows, "menuDtlCd", "소메뉴코드");
      if (err) {
        detail.setErrorRowIds(new Set(err.issues.map((i) => i.rowId)));
        setDetailMessage(err.message);
      }
    } finally {
      detailSavingRef.current = false;
    }
  }, [detail, selectedMst, isCoreDtlRow, savedUrls, refreshSession]);

  return (
    <>
      <PageTitle>메뉴 관리</PageTitle>
      <form
        className={styles.searchBar}
        onSubmit={(e) => {
          e.preventDefault();
          handleSearch();
        }}
      >
        <label className={styles.searchLabel} htmlFor="keyword">
          메뉴코드/메뉴명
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
        title="대메뉴"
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
        title={`소메뉴 : ${selectedMst ? selectedMst.menuNm || "(대메뉴명 없음)" : "선택한 대메뉴 없음"}`}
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
