"use client";

import { AgGridReact } from "ag-grid-react";
import type { ColDef, EditableCallbackParams, ValueFormatterParams } from "ag-grid-community";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useCurrentUser, useUnsavedChangesGuard } from "@/components/AppShell";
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
  saveErrorToMessage,
  statusColumn,
  textColumn,
  trimText,
  useEditableRows,
} from "@/lib/editableGrid";
import type { RoleCd, SaveResult, UserMst } from "@/lib/types";
import { USER_NM_MAX_LENGTH, userNmIssue } from "@/lib/userRules";

type Row = EditRow<UserMst>;
type RoleFilter = "ALL" | RoleCd;

const UNSAVED_SEARCH_CONFIRM = "저장하지 않은 변경 사항이 있습니다. 다시 조회할까요?";
const SELF_DELETE_BLOCKED = "본인 계정은 삭제할 수 없습니다.";

const ROLE_LABEL: Record<RoleCd, string> = { ADMIN: "관리자", USER: "일반" };

function roleFormatter(p: ValueFormatterParams): string {
  return ROLE_LABEL[p.value as RoleCd] ?? "";
}

/** 행 추가가 없는 화면이라 쓰이지 않지만 useEditableRows 에 필요하다 */
function emptyUser(): UserMst {
  return { userId: 0, email: "", userNm: "", roleCd: "USER", regDt: "", updDt: "" };
}

/** GET /api/users (관리자만) */
async function fetchUsers(keyword: string, roleFilter: RoleFilter): Promise<UserMst[]> {
  const params = new URLSearchParams({ keyword, roleCd: roleFilter === "ALL" ? "" : roleFilter });
  const res = await apiRequest<{ items: UserMst[] }>(`/api/users?${params}`);
  return res.items;
}

function validateUserRows(rows: Row[]): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  for (const r of rows) {
    if (r._status !== "수정") continue;
    const message = userNmIssue(r.userNm);
    if (message) issues.push({ rowId: r._rowId, message });
  }
  return issues;
}

/**
 * SCR-004 사용자 관리 (1-grid, 관리자만)
 * - 행 추가 없음. 새 사용자는 회원가입으로만 만든다 (D-019)
 * - 본인 계정은 삭제할 수 없고, 본인 권한도 바꿀 수 없다 (서버도 거절한다)
 * - 일반 사용자가 들어오면 /codes 로 보낸다 (R-019). API 도 관리자가 아니면 403
 */
export default function UsersPage() {
  const router = useRouter();
  const currentUser = useCurrentUser();
  const isAdmin = currentUser?.roleCd === "ADMIN";
  /** 본인 행 구분. 이메일은 user_mst 에서 UNIQUE 이고 grid 에서 바꿀 수 없다 */
  const myEmail = currentUser?.email ?? null;

  const gridRef = useRef<AgGridReact<Row>>(null);
  const [keyword, setKeyword] = useState("");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("ALL");
  const [message, setMessage] = useState<GridMessage | null>(null);
  const savingRef = useRef(false);

  const grid = useEditableRows<UserMst>(emptyUser);
  const { rows, setRows, errorRowIds, setErrorRowIds } = grid;
  const loadRows = grid.load;
  useUnsavedChangesGuard(grid.hasChanges);

  // 일반 사용자는 코드 관리로 보낸다
  useEffect(() => {
    if (currentUser && !isAdmin) router.replace("/codes");
  }, [currentUser, isAdmin, router]);

  // 관리자면 화면에 들어올 때마다 전체 사용자를 DB 에서 조회한다.
  // ref 는 개발 모드(StrictMode)에서 effect 가 두 번 실행되어 두 번 조회하는 것을 막는다.
  const initialLoadRef = useRef(false);
  useEffect(() => {
    if (!isAdmin || initialLoadRef.current) return;
    initialLoadRef.current = true;
    fetchUsers("", "ALL")
      .then(loadRows)
      .catch((e) => setMessage(loadErrorToMessage(e)));
  }, [isAdmin, loadRows]);

  const columnDefs = useMemo<ColDef<Row>[]>(
    () => [
      statusColumn<UserMst>(),
      { headerName: "이메일", field: "email", flex: 1, minWidth: 220, editable: false },
      textColumn<UserMst>("이름", "userNm", USER_NM_MAX_LENGTH, { width: 180 }),
      {
        headerName: "권한",
        field: "roleCd",
        width: 120,
        cellEditor: "agSelectCellEditor",
        cellEditorParams: { values: ["ADMIN", "USER"] },
        valueFormatter: roleFormatter,
        // 본인 권한은 바꿀 수 없다
        editable: (p: EditableCallbackParams<Row>) =>
          editableFor<UserMst>()(p) && p.data?.email !== myEmail,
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
    [myEmail],
  );

  const rowClassRules = useMemo(() => errorRowClassRules<UserMst>(errorRowIds), [errorRowIds]);
  useEffect(() => {
    gridRef.current?.api?.redrawRows();
  }, [rowClassRules]);

  const handleSearch = useCallback(async () => {
    if (grid.hasChanges && !window.confirm(UNSAVED_SEARCH_CONFIRM)) return;
    try {
      grid.load(await fetchUsers(keyword, roleFilter));
      setMessage(null);
    } catch (e) {
      setMessage(loadErrorToMessage(e));
    }
  }, [grid, keyword, roleFilter]);

  const handleDelete = useCallback(() => {
    const selected = gridRef.current?.api?.getSelectedRows()[0];
    if (!selected) {
      setMessage({ type: "error", text: "삭제할 행을 선택하세요." });
      return;
    }
    if (selected.email === myEmail) {
      setMessage({ type: "error", text: SELF_DELETE_BLOCKED });
      return;
    }
    grid.markDeleted(selected._rowId);
    setMessage(null);
    setErrorRowIds(new Set());
  }, [grid, myEmail, setErrorRowIds]);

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
      roleCd: r.roleCd,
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
    } catch (e) {
      const err = saveErrorToMessage(e, plan, api, rows, "email", "이메일");
      if (err) {
        setErrorRowIds(new Set(err.issues.map((i) => i.rowId)));
        setMessage(err.message);
      }
    } finally {
      savingRef.current = false;
    }
  }, [grid.hasChanges, rows, setRows, setErrorRowIds]);

  if (!isAdmin) return null;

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
        <label className={styles.searchLabel} htmlFor="roleFilter">
          권한
        </label>
        <select
          id="roleFilter"
          className={styles.searchSelect}
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value as RoleFilter)}
        >
          <option value="ALL">전체</option>
          <option value="ADMIN">관리자</option>
          <option value="USER">일반</option>
        </select>
        <span className={styles.spacer} />
        <button type="submit" className={styles.primaryButton}>
          조회
        </button>
      </form>

      <GridSection onDelete={handleDelete} onSave={handleSave} message={message} gridClassName={styles.gridTall}>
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
