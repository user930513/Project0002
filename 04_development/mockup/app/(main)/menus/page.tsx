"use client";

import { AgGridReact } from "ag-grid-react";
import type { ColDef, EditableCallbackParams, SelectionChangedEvent } from "ag-grid-community";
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
import { CORE_MENU_URLS, useScreenPermission } from "@/lib/permission";
import type { MenuDtl, MenuMst } from "@/lib/types";

type MstRow = EditRow<MenuMst>;
type DtlRow = EditRow<MenuDtl>;

const UNSAVED_MOVE_CONFIRM = "저장하지 않은 변경 사항이 있습니다. 이동할까요?";
const UNSAVED_SEARCH_CONFIRM = "저장하지 않은 변경 사항이 있습니다. 다시 조회할까요?";
const MENU_HAS_DTL = "소메뉴가 남아 있는 대메뉴는 삭제할 수 없습니다. 소메뉴를 먼저 삭제하세요.";
const URL_MAX_LENGTH = 200;
// 핵심 화면 보호 (D-029)
const CORE_DTL_DELETE = "그룹 관리·메뉴 관리 소메뉴는 삭제할 수 없습니다.";
const CORE_DTL_URL = "그룹 관리·메뉴 관리 소메뉴는 경로를 바꿀 수 없습니다.";
const CORE_DTL_UNUSED = "그룹 관리·메뉴 관리 소메뉴는 미사용으로 바꿀 수 없습니다.";
const CORE_MST_UNUSED = "그룹 관리·메뉴 관리 소메뉴가 속한 대메뉴는 미사용으로 바꿀 수 없습니다.";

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

function filterMst(data: MenuMst[], keyword: string): MenuMst[] {
  const kw = keyword.trim().toLowerCase();
  if (!kw) return data;
  return data.filter(
    (m) => m.menuCd.toLowerCase().includes(kw) || m.menuNm.toLowerCase().includes(kw),
  );
}

const defaultColDef: ColDef = { resizable: true, sortable: true, suppressMovable: true };
const rowSelection = { mode: "singleRow", checkboxes: false, enableClickSelection: true } as const;

/**
 * SCR-008 메뉴 관리 (2-grid, 마스터-디테일: menu_mst - menu_dtl)
 * - 마스터-디테일 동작은 SCR-005 코드 관리와 같다
 * - 경로(URL): 필수, "/" 로 시작, 전체 소메뉴에서 중복 불가, 최대 200자
 * - 소메뉴가 남은 대메뉴는 삭제 불가. 소메뉴를 삭제하면 그 화면 권한도 지운다
 * - 핵심 화면 보호 (D-029): 그룹 관리·메뉴 관리 소메뉴는 삭제·경로 변경·미사용 불가,
 *   속한 대메뉴도 미사용 불가. 저장소의 경로로 찾는다 (경로를 못 바꾸므로 보호가 유지된다)
 */
export default function MenusPage() {
  const { menuMst, setMenuMst, menuDtl, setMenuDtl, menuUserRole, setMenuUserRole } =
    useMockStore();
  const readOnly = !useScreenPermission().save;
  const masterRef = useRef<AgGridReact<MstRow>>(null);
  const detailRef = useRef<AgGridReact<DtlRow>>(null);

  const [keyword, setKeyword] = useState("");
  const [masterMessage, setMasterMessage] = useState<GridMessage | null>(null);
  const [detailMessage, setDetailMessage] = useState<GridMessage | null>(null);
  const [selectedRowId, setSelectedRowId] = useState<string | null>(null);

  const master = useEditableRows<MenuMst>(emptyMst, () => menuMst);
  const detail = useEditableRows<MenuDtl>(emptyDtl);
  useUnsavedChangesGuard(master.hasChanges || detail.hasChanges);

  /** 저장된 소메뉴가 핵심 화면(그룹 관리·메뉴 관리)인지 */
  const isCoreDtl = useCallback(
    (menuCd: string, menuDtlCd: string) => {
      const saved = menuDtl.find((d) => d.menuCd === menuCd && d.menuDtlCd === menuDtlCd);
      return !!saved && CORE_MENU_URLS.includes(saved.menuUrl);
    },
    [menuDtl],
  );
  const isCoreDtlRow = useCallback(
    (r: DtlRow | undefined) => !!r && r._status !== "신규" && isCoreDtl(r.menuCd, r.menuDtlCd),
    [isCoreDtl],
  );
  /** 저장된 대메뉴에 핵심 화면 소메뉴가 있는지 */
  const hasCoreDtl = useCallback(
    (menuCd: string) =>
      menuDtl.some((d) => d.menuCd === menuCd && CORE_MENU_URLS.includes(d.menuUrl)),
    [menuDtl],
  );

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
              editableFor<MenuMst>()(p) &&
              !(p.data?._status !== "신규" && hasCoreDtl(p.data?.menuCd ?? "")),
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
            editable: (p: EditableCallbackParams<DtlRow>) =>
              editableFor<MenuDtl>()(p) && !isCoreDtlRow(p.data),
          }),
          sortOrderColumn<MenuDtl>(),
          {
            ...usageColumn<MenuDtl>(),
            // 핵심 화면 소메뉴는 미사용으로 바꿀 수 없다 (D-029)
            editable: (p: EditableCallbackParams<DtlRow>) =>
              editableFor<MenuDtl>()(p) && !isCoreDtlRow(p.data),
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
    (m: MstRow | null) => {
      if (!m || m._status === "신규") {
        detail.load([]);
      } else {
        detail.load(menuDtl.filter((d) => d.menuCd === m.menuCd));
      }
      setDetailMessage(null);
    },
    [detail, menuDtl],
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
    master.load(filterMst(menuMst, keyword));
    detail.load([]);
    setSelectedRowId(null);
    setMasterMessage(null);
    setDetailMessage(null);
  }, [master, detail, menuMst, keyword]);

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
    if (selected._status !== "신규" && menuDtl.some((d) => d.menuCd === selected.menuCd)) {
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
  }, [master, detail, menuDtl, selectedRowId]);

  const handleMasterSave = useCallback(() => {
    const api = masterRef.current?.api;
    const rows = master.rows;
    if (!master.hasChanges) {
      setMasterMessage({ type: "info", text: "저장할 변경 사항이 없습니다." });
      return;
    }
    const savedInGrid = new Set(rows.filter((r) => r._status !== "신규").map((r) => r.menuCd));
    const existingKeys = new Set(menuMst.map((m) => m.menuCd).filter((k) => !savedInGrid.has(k)));
    const issues: ValidationIssue[] = validateCodeRows(rows, {
      keyField: "menuCd",
      keyLabel: "메뉴코드",
      nameField: "menuNm",
      nameLabel: "대메뉴명",
      hasSortOrder: true,
      existingKeys,
    });
    for (const r of rows) {
      if (r._status === "삭제" && menuDtl.some((d) => d.menuCd === r.menuCd)) {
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
        text: "입력 오류가 있어 저장하지 않았습니다. 아래 행을 확인하세요.",
        details: describeIssues(api, rows, issues, "menuCd", "메뉴코드"),
      });
      return;
    }

    const now = new Date().toISOString();
    let added = 0;
    let modified = 0;
    let deleted = 0;
    const deletedKeys = new Set<string>();
    const modifiedByKey = new Map<string, MenuMst>();
    const newMst: MenuMst[] = [];
    const nextRows: MstRow[] = [];
    let selectedDeleted = false;

    for (const r of rows) {
      if (r._status === "삭제") {
        deletedKeys.add(r.menuCd);
        deleted += 1;
        if (r._rowId === selectedRowId) selectedDeleted = true;
        continue;
      }
      if (r._status === "") {
        nextRows.push(r);
        continue;
      }
      const clean: MenuMst = {
        ...stripRow(r),
        menuCd: trimText(r.menuCd),
        menuNm: trimText(r.menuNm),
        updDt: now,
        regDt: r._status === "신규" ? now : r.regDt,
      };
      if (r._status === "신규") {
        newMst.push(clean);
        added += 1;
      } else {
        modifiedByKey.set(clean.menuCd, clean);
        modified += 1;
      }
      nextRows.push({ ...clean, _rowId: r._rowId, _status: "" });
    }

    setMenuMst([
      ...menuMst
        .filter((m) => !deletedKeys.has(m.menuCd))
        .map((m) => modifiedByKey.get(m.menuCd) ?? m),
      ...newMst,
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
  }, [master, detail, menuMst, menuDtl, setMenuMst, selectedRowId, hasCoreDtl]);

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

  const handleDetailSave = useCallback(() => {
    const api = detailRef.current?.api;
    const rows = detail.rows;
    if (!detail.hasChanges) {
      setDetailMessage({ type: "info", text: "저장할 변경 사항이 없습니다." });
      return;
    }
    if (!selectedMst || selectedMst._status === "신규") {
      setDetailMessage({ type: "error", text: "저장된 대메뉴를 선택하세요." });
      return;
    }
    const menuCd = selectedMst.menuCd;
    const savedInGrid = new Set(rows.filter((r) => r._status !== "신규").map((r) => r.menuDtlCd));
    const existingKeys = new Set(
      menuDtl
        .filter((d) => d.menuCd === menuCd)
        .map((d) => d.menuDtlCd)
        .filter((k) => !savedInGrid.has(k)),
    );
    const issues = validateCodeRows(rows, {
      keyField: "menuDtlCd",
      keyLabel: "소메뉴코드",
      nameField: "menuDtlNm",
      nameLabel: "소메뉴명",
      hasSortOrder: true,
      existingKeys,
    });

    // 경로(URL): 필수, "/" 로 시작, 최대 200자, 전체 소메뉴에서 중복 불가
    const active = rows.filter((r) => r._status !== "삭제");
    const otherUrls = new Set(menuDtl.filter((d) => d.menuCd !== menuCd).map((d) => d.menuUrl));
    const urlCount = new Map<string, number>();
    for (const r of active) {
      const u = trimText(r.menuUrl);
      if (u) urlCount.set(u, (urlCount.get(u) ?? 0) + 1);
    }
    for (const r of active) {
      if (r._status === "") continue;
      const u = trimText(r.menuUrl);
      if (!u) {
        issues.push({ rowId: r._rowId, message: "경로(URL)는 필수입니다." });
        continue;
      }
      if (!u.startsWith("/"))
        issues.push({ rowId: r._rowId, message: '경로(URL)는 "/"로 시작해야 합니다.' });
      if (u.length > URL_MAX_LENGTH)
        issues.push({ rowId: r._rowId, message: `경로(URL)는 최대 ${URL_MAX_LENGTH}자입니다.` });
      if ((urlCount.get(u) ?? 0) > 1 || otherUrls.has(u))
        issues.push({ rowId: r._rowId, message: `경로(URL) "${u}"가 중복됩니다.` });
    }

    // 핵심 화면 보호 (D-029)
    for (const r of rows) {
      if (r._status === "신규" || !isCoreDtlRow(r)) continue;
      const saved = menuDtl.find((d) => d.menuCd === menuCd && d.menuDtlCd === r.menuDtlCd);
      if (r._status === "삭제") issues.push({ rowId: r._rowId, message: CORE_DTL_DELETE });
      if (r._status === "수정" && saved && trimText(r.menuUrl) !== saved.menuUrl)
        issues.push({ rowId: r._rowId, message: CORE_DTL_URL });
      if (r._status === "수정" && !r.useYn)
        issues.push({ rowId: r._rowId, message: CORE_DTL_UNUSED });
    }

    if (issues.length > 0) {
      detail.setErrorRowIds(new Set(issues.map((i) => i.rowId)));
      setDetailMessage({
        type: "error",
        text: "입력 오류가 있어 저장하지 않았습니다. 아래 행을 확인하세요.",
        details: describeIssues(api, rows, issues, "menuDtlCd", "소메뉴코드"),
      });
      return;
    }

    const now = new Date().toISOString();
    let added = 0;
    let modified = 0;
    let deleted = 0;
    const deletedKeys = new Set<string>();
    const modifiedByKey = new Map<string, MenuDtl>();
    const newDtl: MenuDtl[] = [];
    const nextRows: DtlRow[] = [];

    for (const r of rows) {
      if (r._status === "삭제") {
        deletedKeys.add(r.menuDtlCd);
        deleted += 1;
        continue;
      }
      if (r._status === "") {
        nextRows.push(r);
        continue;
      }
      const clean: MenuDtl = {
        ...stripRow(r),
        menuCd,
        menuDtlCd: trimText(r.menuDtlCd),
        menuDtlNm: trimText(r.menuDtlNm),
        menuUrl: trimText(r.menuUrl),
        updDt: now,
        regDt: r._status === "신규" ? now : r.regDt,
      };
      if (r._status === "신규") {
        newDtl.push(clean);
        added += 1;
      } else {
        modifiedByKey.set(clean.menuDtlCd, clean);
        modified += 1;
      }
      nextRows.push({ ...clean, _rowId: r._rowId, _status: "" });
    }

    setMenuDtl([
      ...menuDtl
        .filter((d) => !(d.menuCd === menuCd && deletedKeys.has(d.menuDtlCd)))
        .map((d) => (d.menuCd === menuCd ? (modifiedByKey.get(d.menuDtlCd) ?? d) : d)),
      ...newDtl,
    ]);
    // 소메뉴를 삭제하면 그 소메뉴의 화면 권한도 지운다 (ON DELETE CASCADE)
    if (deletedKeys.size > 0) {
      setMenuUserRole(
        menuUserRole.filter((p) => !(p.menuCd === menuCd && deletedKeys.has(p.menuDtlCd))),
      );
    }
    detail.setRows(nextRows);
    detail.setErrorRowIds(new Set());
    setDetailMessage({
      type: "info",
      text: `저장했습니다. (신규 ${added}건, 수정 ${modified}건, 삭제 ${deleted}건)`,
    });
  }, [detail, selectedMst, menuDtl, setMenuDtl, menuUserRole, setMenuUserRole, isCoreDtlRow]);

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
