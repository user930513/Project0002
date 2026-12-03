"use client";

import { AgGridReact } from "ag-grid-react";
import type { ColDef, EditableCallbackParams, ValueFormatterParams } from "ag-grid-community";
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
  dateTimeFormatter,
  describeIssues,
  editableFor,
  errorRowClassRules,
  getRowIdOf,
  gridLocaleText,
  gridTheme,
  loadErrorToMessage,
  readOnlyColumns,
  saveErrorToMessage,
  statusColumn,
  textColumn,
  trimText,
  useEditableRows,
} from "@/lib/editableGrid";
import { GRP_REQUIRED, SELF_DELETE_BLOCKED } from "@/lib/permissionRules";
import type { SaveResult, UserGrp, UserGrpWithCount, UserMst } from "@/lib/types";
import { USER_NM_MAX_LENGTH, userNmIssue } from "@/lib/userRules";

type Row = EditRow<UserMst>;
/** "ALL" 또는 그룹코드 */
type GrpFilter = string;

const UNSAVED_SEARCH_CONFIRM = "저장하지 않은 변경 사항이 있습니다. 다시 조회할까요?";

/** 행 추가가 없는 화면이라 쓰이지 않지만 useEditableRows 에 필요하다 */
function emptyUser(): UserMst {
  return { userId: 0, email: "", userNm: "", grpCd: "", regDt: "", updDt: "" };
}

/** GET /api/users (사용자 관리 조회 권한) */
async function fetchUsers(keyword: string, grpFilter: GrpFilter): Promise<UserMst[]> {
  const params = new URLSearchParams({ keyword, grpCd: grpFilter === "ALL" ? "" : grpFilter });
  const res = await apiRequest<{ items: UserMst[] }>(`/api/users?${params}`);
  return res.items;
}

/** GET /api/groups: 그룹 선택 목록 (정렬순서 → 그룹코드 순, 미사용 포함) */
async function fetchGroups(): Promise<UserGrp[]> {
  const res = await apiRequest<{ items: UserGrpWithCount[] }>("/api/groups?keyword=");
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  return res.items.map(({ userCount, ...g }) => g);
}

function validateUserRows(rows: Row[]): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  for (const r of rows) {
    if (r._status !== "수정") continue;
    const message = userNmIssue(r.userNm);
    if (message) issues.push({ rowId: r._rowId, message });
    if (!trimText(r.grpCd)) issues.push({ rowId: r._rowId, message: GRP_REQUIRED });
  }
  return issues;
}

/**
 * SCR-004 사용자 관리 (1-grid, 화면 권한)
 * - 행 추가 없음. 새 사용자는 회원가입으로만 만든다 (D-019)
 * - 본인 계정은 삭제할 수 없고, 본인 그룹도 바꿀 수 없다 (D-028, 서버도 거절한다)
 * - 그룹 선택 목록에는 "사용" 그룹만 나온다. 검색 조건의 그룹 목록에는 미사용 그룹도 나온다 (D-029)
 * - 조회 권한이 없으면 공통 레이아웃이 첫 허용 화면으로 보내고, 저장 권한이 없으면 버튼을 숨기고 편집을 막는다
 */
export default function UsersPage() {
  const currentUser = useCurrentUser();
  const readOnly = !useScreenPermission().save;
  const refreshSession = useRefreshSession();
  const myUserId = currentUser?.userId ?? null;
  const [groups, setGroups] = useState<UserGrp[]>([]);

  const gridRef = useRef<AgGridReact<Row>>(null);
  const [keyword, setKeyword] = useState("");
  const [grpFilter, setGrpFilter] = useState<GrpFilter>("ALL");
  const [message, setMessage] = useState<GridMessage | null>(null);
  const savingRef = useRef(false);

  const grid = useEditableRows<UserMst>(emptyUser);
  const { rows, setRows, errorRowIds, setErrorRowIds } = grid;
  const loadRows = grid.load;
  useUnsavedChangesGuard(grid.hasChanges);

  // 화면에 들어올 때마다 전체 사용자와 그룹 목록을 DB 에서 조회한다.
  // ref 는 개발 모드(StrictMode)에서 effect 가 두 번 실행되어 두 번 조회하는 것을 막는다.
  const initialLoadRef = useRef(false);
  useEffect(() => {
    if (initialLoadRef.current) return;
    initialLoadRef.current = true;
    Promise.all([fetchUsers("", "ALL"), fetchGroups()])
      .then(([users, grps]) => {
        setGroups(grps);
        loadRows(users);
      })
      .catch((e) => setMessage(loadErrorToMessage(e)));
  }, [loadRows]);

  const columnDefs = useMemo<ColDef<Row>[]>(() => {
    const grpName = (p: ValueFormatterParams) =>
      groups.find((g) => g.grpCd === p.value)?.grpNm ?? (p.value as string) ?? "";
    return readOnlyColumns<UserMst>(
      [
        statusColumn<UserMst>(),
        { headerName: "이메일", field: "email", flex: 1, minWidth: 220, editable: false },
        textColumn<UserMst>("이름", "userNm", USER_NM_MAX_LENGTH, { width: 180 }),
        {
          headerName: "그룹",
          field: "grpCd",
          width: 160,
          cellEditor: "agSelectCellEditor",
          // 사용여부가 "사용"인 그룹만 고를 수 있다
          cellEditorParams: { values: groups.filter((g) => g.useYn).map((g) => g.grpCd) },
          valueFormatter: grpName,
          // 본인 그룹은 바꿀 수 없다 (D-028)
          editable: (p: EditableCallbackParams<Row>) =>
            editableFor<UserMst>()(p) && p.data?.userId !== myUserId,
        },
        {
          headerName: "등록일시",
          field: "regDt",
          width: 160,
          editable: false,
          valueFormatter: dateTimeFormatter,
        },
        {
          headerName: "수정일시",
          field: "updDt",
          width: 160,
          editable: false,
          valueFormatter: dateTimeFormatter,
        },
      ],
      readOnly,
    );
  }, [myUserId, groups, readOnly]);

  const rowClassRules = useMemo(() => errorRowClassRules<UserMst>(errorRowIds), [errorRowIds]);
  useEffect(() => {
    gridRef.current?.api?.redrawRows();
  }, [rowClassRules]);

  const handleSearch = useCallback(async () => {
    if (grid.hasChanges && !window.confirm(UNSAVED_SEARCH_CONFIRM)) return;
    try {
      const [users, grps] = await Promise.all([fetchUsers(keyword, grpFilter), fetchGroups()]);
      setGroups(grps);
      grid.load(users);
      setMessage(null);
    } catch (e) {
      setMessage(loadErrorToMessage(e));
    }
  }, [grid, keyword, grpFilter]);

  const handleDelete = useCallback(() => {
    const selected = gridRef.current?.api?.getSelectedRows()[0];
    if (!selected) {
      setMessage({ type: "error", text: "삭제할 행을 선택하세요." });
      return;
    }
    if (selected.userId === myUserId) {
      setMessage({ type: "error", text: SELF_DELETE_BLOCKED });
      return;
    }
    grid.markDeleted(selected._rowId);
    setMessage(null);
    setErrorRowIds(new Set());
  }, [grid, myUserId, setErrorRowIds]);

  const handleSave = useCallback(async () => {
    const api = gridRef.current?.api;
    if (savingRef.current) return;
    if (!grid.hasChanges) {
      setMessage({ type: "info", text: "저장할 변경 사항이 없습니다." });
      return;
    }
    const issues = validateUserRows(rows);
    if (issues.length > 0) {
      setErrorRowIds(new Set(issues.map((i) => i.rowId)));
      setMessage({
        type: "error",
        text: VALIDATION_ERROR_TEXT,
        details: describeIssues(api, rows, issues, "email", "이메일"),
      });
      const first = api?.getRowNode(issues[0].rowId);
      if (first?.rowIndex !== undefined && first?.rowIndex !== null) {
        api?.ensureIndexVisible(first.rowIndex);
      }
      return;
    }

    // 비밀번호는 grid 에서 다루지 않는다. 추가가 없으므로 created 는 항상 비어 있다
    const plan = buildSavePlan(rows, "userId", (r) => ({
      userId: r.userId,
      userNm: trimText(r.userNm),
      grpCd: trimText(r.grpCd),
    }));
    savingRef.current = true;
    try {
      const res = await apiRequest<SaveResult<UserMst>>("/api/users/save", {
        method: "POST",
        body: { updated: plan.payload.updated, deleted: plan.payload.deleted },
      });
      setRows(applySaved(rows, res.saved, "userId"));
      setErrorRowIds(new Set());
      const { updated, deleted } = res.counts;
      setMessage({ type: "info", text: `저장했습니다. (수정 ${updated}건, 삭제 ${deleted}건)` });
      // 본인 이름 등이 바뀌었을 수 있으므로 헤더·메뉴를 DB 값으로 맞춘다
      void refreshSession();
    } catch (e) {
      const err = saveErrorToMessage(e, plan, api, rows, "email", "이메일");
      if (err) {
        setErrorRowIds(new Set(err.issues.map((i) => i.rowId)));
        setMessage(err.message);
      }
    } finally {
      savingRef.current = false;
    }
  }, [grid.hasChanges, rows, setRows, setErrorRowIds, refreshSession]);

  return (
    <>
      <PageTitle>사용자 관리</PageTitle>
      <form
        className={styles.searchBar}
        onSubmit={(e) => {
          e.preventDefault();
          handleSearch();
        }}
      >
        <label className={styles.searchLabel} htmlFor="keyword">
          이메일/이름
        </label>
        <input
          id="keyword"
          className={styles.searchInput}
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
        />
        <label className={styles.searchLabel} htmlFor="grpFilter">
          그룹
        </label>
        <select
          id="grpFilter"
          className={styles.searchSelect}
          value={grpFilter}
          onChange={(e) => setGrpFilter(e.target.value)}
        >
          <option value="ALL">전체</option>
          {groups.map((g) => (
            <option key={g.grpCd} value={g.grpCd}>
              {g.grpNm}
            </option>
          ))}
        </select>
        <span className={styles.spacer} />
        <button type="submit" className={styles.primaryButton}>
          조회
        </button>
      </form>

      <GridSection
        readOnly={readOnly}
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
