"use client";

import { AgGridReact } from "ag-grid-react";
import type { ColDef, EditableCallbackParams, ValueFormatterParams } from "ag-grid-community";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useUnsavedChangesGuard } from "@/components/AppShell";
import GridSection from "@/components/GridSection";
import PageTitle from "@/components/PageTitle";
import styles from "@/components/GridPage.module.css";
import {
  type EditRow,
  type GridMessage,
  type ValidationIssue,
  dateTimeFormatter,
  describeIssues,
  editableFor,
  errorRowClassRules,
  getRowIdOf,
  gridLocaleText,
  gridTheme,
  statusColumn,
  stripRow,
  textColumn,
  trimText,
  useEditableRows,
} from "@/lib/editableGrid";
import { useMockStore } from "@/lib/MockStore";
import type { RoleCd, UserMst } from "@/lib/types";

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
  return { userId: 0, email: "", pwd: "", userNm: "", roleCd: "USER", regDt: "", updDt: "" };
}

function filterUsers(data: UserMst[], keyword: string, roleFilter: RoleFilter): UserMst[] {
  const kw = keyword.trim().toLowerCase();
  return data.filter((u) => {
    if (roleFilter !== "ALL" && u.roleCd !== roleFilter) return false;
    if (!kw) return true;
    return u.email.toLowerCase().includes(kw) || u.userNm.toLowerCase().includes(kw);
  });
}

function validateUserRows(rows: Row[]): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  for (const r of rows) {
    if (r._status !== "수정") continue;
    const name = trimText(r.userNm);
    if (!name) issues.push({ rowId: r._rowId, message: "이름은 필수입니다." });
    else if (name.length > 100) issues.push({ rowId: r._rowId, message: "이름은 최대 100자입니다." });
  }
  return issues;
}

/**
 * SCR-004 사용자 관리 (1-grid, 관리자만)
 * - 행 추가 없음. 새 사용자는 회원가입으로만 만든다 (D-019)
 * - 본인 계정은 삭제할 수 없고, 본인 권한도 바꿀 수 없다
 * - 일반 사용자가 들어오면 /codes 로 보낸다 (R-019)
 */
export default function UsersPage() {
  const router = useRouter();
  const { users, setUsers, currentUser } = useMockStore();
  const isAdmin = currentUser?.roleCd === "ADMIN";
  const myUserId = currentUser?.userId ?? null;

  const gridRef = useRef<AgGridReact<Row>>(null);
  const [keyword, setKeyword] = useState("");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("ALL");
  const [message, setMessage] = useState<GridMessage | null>(null);

  const grid = useEditableRows<UserMst>(emptyUser, () => users);
  const { rows, setRows, errorRowIds, setErrorRowIds } = grid;
  useUnsavedChangesGuard(grid.hasChanges);

  // 일반 사용자는 코드 관리로 보낸다
  useEffect(() => {
    if (currentUser && !isAdmin) router.replace("/codes");
  }, [currentUser, isAdmin, router]);

  const columnDefs = useMemo<ColDef<Row>[]>(
    () => [
      statusColumn<UserMst>(),
      { headerName: "이메일", field: "email", flex: 1, minWidth: 220, editable: false },
      textColumn<UserMst>("이름", "userNm", 100, { width: 180 }),
      {
        headerName: "권한",
        field: "roleCd",
        width: 120,
        cellEditor: "agSelectCellEditor",
        cellEditorParams: { values: ["ADMIN", "USER"] },
        valueFormatter: roleFormatter,
        // 본인 권한은 바꿀 수 없다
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
    [myUserId],
  );

  const rowClassRules = useMemo(() => errorRowClassRules<UserMst>(errorRowIds), [errorRowIds]);
  useEffect(() => {
    gridRef.current?.api?.redrawRows();
  }, [rowClassRules]);

  const handleSearch = useCallback(() => {
    if (grid.hasChanges && !window.confirm(UNSAVED_SEARCH_CONFIRM)) return;
    grid.load(filterUsers(users, keyword, roleFilter));
    setMessage(null);
  }, [grid, users, keyword, roleFilter]);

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

  const handleSave = useCallback(() => {
    const api = gridRef.current?.api;
    if (!grid.hasChanges) {
      setMessage({ type: "info", text: "저장할 변경 사항이 없습니다." });
      return;
    }
    const issues = validateUserRows(rows);
    if (issues.length > 0) {
      setErrorRowIds(new Set(issues.map((i) => i.rowId)));
      setMessage({
        type: "error",
        text: "입력 오류가 있어 저장하지 않았습니다. 아래 행을 확인하세요.",
        details: describeIssues(api, rows, issues, "email", "이메일"),
      });
      const first = api?.getRowNode(issues[0].rowId);
      if (first?.rowIndex !== undefined && first?.rowIndex !== null) {
        api?.ensureIndexVisible(first.rowIndex);
      }
      return;
    }

    const now = new Date().toISOString();
    let modified = 0;
    let deleted = 0;
    const deletedIds = new Set<number>();
    const modifiedById = new Map<number, UserMst>();
    const nextRows: Row[] = [];

    for (const r of rows) {
      if (r._status === "삭제") {
        deletedIds.add(r.userId);
        deleted += 1;
        continue;
      }
      if (r._status === "") {
        nextRows.push(r);
        continue;
      }
      const clean: UserMst = { ...stripRow(r), userNm: trimText(r.userNm), updDt: now };
      modifiedById.set(clean.userId, clean);
      modified += 1;
      nextRows.push({ ...clean, _rowId: r._rowId, _status: "" });
    }

    // 비밀번호(pwd)는 grid 에서 다루지 않으므로 저장소의 값을 그대로 둔다
    setUsers(
      users
        .filter((u) => !deletedIds.has(u.userId))
        .map((u) => {
          const m = modifiedById.get(u.userId);
          return m ? { ...u, userNm: m.userNm, roleCd: m.roleCd, updDt: m.updDt } : u;
        }),
    );
    setRows(nextRows);
    setErrorRowIds(new Set());
    setMessage({
      type: "info",
      text: `저장했습니다. (수정 ${modified}건, 삭제 ${deleted}건)`,
    });
  }, [grid.hasChanges, rows, users, setUsers, setRows, setErrorRowIds]);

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

      <GridSection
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
