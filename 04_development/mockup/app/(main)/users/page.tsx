"use client";

import { AgGridReact } from "ag-grid-react";
import type { ColDef, EditableCallbackParams, ValueFormatterParams } from "ag-grid-community";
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
  readOnlyColumns,
  statusColumn,
  stripRow,
  textColumn,
  trimText,
  useEditableRows,
} from "@/lib/editableGrid";
import { useMockStore } from "@/lib/MockStore";
import { useScreenPermission } from "@/lib/permission";
import type { UserGrp, UserMst } from "@/lib/types";

type Row = EditRow<UserMst>;
/** "ALL" 또는 그룹코드 */
type GrpFilter = string;
/** 잠금 검색 조건: 전체 / 잠김 / 정상 (R-031) */
type LockFilter = "ALL" | "LOCKED" | "NORMAL";

const UNSAVED_SEARCH_CONFIRM = "저장하지 않은 변경 사항이 있습니다. 다시 조회할까요?";
const SELF_DELETE_BLOCKED = "본인 계정은 삭제할 수 없습니다.";
const LOCK_ONLY_RELEASE = "잠금은 정상으로 바꾸는 것(잠금 해제)만 할 수 있습니다.";

function lockFormatter(p: ValueFormatterParams): string {
  return p.value === true ? "잠김" : p.value === false ? "정상" : "";
}

function sortGroups(groups: UserGrp[]): UserGrp[] {
  return [...groups].sort(
    (a, b) => (a.sortOrd ?? 0) - (b.sortOrd ?? 0) || a.grpCd.localeCompare(b.grpCd),
  );
}

/** 행 추가가 없는 화면이라 쓰이지 않지만 useEditableRows 에 필요하다 */
function emptyUser(): UserMst {
  return {
    userId: 0,
    loginId: "",
    email: null,
    loginFailCnt: 0,
    lockYn: false,
    pwdChgDt: "",
    pwd: "",
    userNm: "",
    grpCd: "",
    regDt: "",
    updDt: "",
  };
}

/** 아이디/이름/이메일은 대소문자를 구분하지 않는다 (D-031) */
function filterUsers(
  data: UserMst[],
  keyword: string,
  grpFilter: GrpFilter,
  lockFilter: LockFilter,
): UserMst[] {
  const kw = keyword.trim().toLowerCase();
  return data.filter((u) => {
    if (grpFilter !== "ALL" && u.grpCd !== grpFilter) return false;
    if (lockFilter === "LOCKED" && !u.lockYn) return false;
    if (lockFilter === "NORMAL" && u.lockYn) return false;
    if (!kw) return true;
    return (
      u.loginId.toLowerCase().includes(kw) ||
      u.userNm.toLowerCase().includes(kw) ||
      (u.email ?? "").toLowerCase().includes(kw)
    );
  });
}

function validateUserRows(rows: Row[], saved: UserMst[]): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  for (const r of rows) {
    if (r._status !== "수정") continue;
    // 잠금은 잠긴 계정을 "정상"으로 바꾸는 것만 된다. 관리자가 잠그는 기능은 없다 (R-028, D-033)
    const before = saved.find((u) => u.userId === r.userId);
    if (r.lockYn && !before?.lockYn) issues.push({ rowId: r._rowId, message: LOCK_ONLY_RELEASE });
    const name = trimText(r.userNm);
    if (!name) issues.push({ rowId: r._rowId, message: "이름은 필수입니다." });
    else if (name.length > 100)
      issues.push({ rowId: r._rowId, message: "이름은 최대 100자입니다." });
    if (!trimText(r.grpCd)) issues.push({ rowId: r._rowId, message: "그룹은 필수입니다." });
  }
  return issues;
}

/**
 * SCR-004 사용자 관리 (1-grid, 화면 권한)
 * - 행 추가 없음. 새 사용자는 회원가입으로만 만든다 (D-019)
 * - 잠긴 행만 잠금 칸에서 "정상"을 고를 수 있고, 저장하면 잠금이 풀리고 실패 횟수가 0이 된다 (R-028, D-033)
 * - 본인 계정은 삭제할 수 없고, 본인 그룹도 바꿀 수 없다 (D-028)
 * - 그룹 선택 목록에는 "사용" 그룹만 나온다
 * - 조회 권한이 없으면 공통 레이아웃이 첫 허용 화면으로 보내고, 저장 권한이 없으면 버튼을 숨기고 편집을 막는다
 */
export default function UsersPage() {
  const { users, setUsers, currentUser, groups } = useMockStore();
  const readOnly = !useScreenPermission().save;
  const myUserId = currentUser?.userId ?? null;
  const sortedGroups = useMemo(() => sortGroups(groups), [groups]);

  const gridRef = useRef<AgGridReact<Row>>(null);
  const [keyword, setKeyword] = useState("");
  const [grpFilter, setGrpFilter] = useState<GrpFilter>("ALL");
  const [lockFilter, setLockFilter] = useState<LockFilter>("ALL");
  const [message, setMessage] = useState<GridMessage | null>(null);

  const grid = useEditableRows<UserMst>(emptyUser, () => users);
  const { rows, setRows, errorRowIds, setErrorRowIds } = grid;
  useUnsavedChangesGuard(grid.hasChanges);

  const columnDefs = useMemo<ColDef<Row>[]>(() => {
    const grpName = (p: ValueFormatterParams) =>
      groups.find((g) => g.grpCd === p.value)?.grpNm ?? (p.value as string) ?? "";
    return readOnlyColumns<UserMst>(
      [
        statusColumn<UserMst>(),
        { headerName: "아이디", field: "loginId", width: 130, editable: false },
        { headerName: "이메일", field: "email", flex: 1, minWidth: 200, editable: false },
        textColumn<UserMst>("이름", "userNm", 100, { width: 150 }),
        {
          headerName: "그룹",
          field: "grpCd",
          width: 160,
          cellEditor: "agSelectCellEditor",
          // 사용여부가 "사용"인 그룹만 고를 수 있다
          cellEditorParams: { values: sortedGroups.filter((g) => g.useYn).map((g) => g.grpCd) },
          valueFormatter: grpName,
          // 본인 그룹은 바꿀 수 없다 (D-028)
          editable: (p: EditableCallbackParams<Row>) =>
            editableFor<UserMst>()(p) && p.data?.userId !== myUserId,
        },
        {
          headerName: "잠금",
          field: "lockYn",
          width: 90,
          cellEditor: "agSelectCellEditor",
          cellEditorParams: { values: [true, false] },
          // boolean 자동 추론(체크박스 표시)을 끄고 "잠김 / 정상" 글자로 표시한다
          cellDataType: false,
          valueFormatter: lockFormatter,
          // 저장된 값이 잠김인 행만 고칠 수 있다 (잠금 해제만, 관리자가 잠그는 기능 없음)
          editable: (p: EditableCallbackParams<Row>) =>
            editableFor<UserMst>()(p) && !!users.find((u) => u.userId === p.data?.userId)?.lockYn,
        },
        {
          headerName: "실패횟수",
          field: "loginFailCnt",
          width: 100,
          type: "rightAligned",
          editable: false,
        },
        {
          headerName: "비밀번호변경일",
          field: "pwdChgDt",
          width: 160,
          editable: false,
          valueFormatter: dateTimeFormatter,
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
  }, [myUserId, groups, sortedGroups, users, readOnly]);

  const rowClassRules = useMemo(() => errorRowClassRules<UserMst>(errorRowIds), [errorRowIds]);
  useEffect(() => {
    gridRef.current?.api?.redrawRows();
  }, [rowClassRules]);

  const handleSearch = useCallback(() => {
    if (grid.hasChanges && !window.confirm(UNSAVED_SEARCH_CONFIRM)) return;
    grid.load(filterUsers(users, keyword, grpFilter, lockFilter));
    setMessage(null);
  }, [grid, users, keyword, grpFilter, lockFilter]);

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
    const issues = validateUserRows(rows, users);
    if (issues.length > 0) {
      setErrorRowIds(new Set(issues.map((i) => i.rowId)));
      setMessage({
        type: "error",
        text: "입력 오류가 있어 저장하지 않았습니다. 아래 행을 확인하세요.",
        details: describeIssues(api, rows, issues, "loginId", "아이디"),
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
      const before = users.find((u) => u.userId === r.userId);
      const clean: UserMst = {
        ...stripRow(r),
        userNm: trimText(r.userNm),
        // 잠금 해제한 행은 실패 횟수도 0으로 보여준다
        loginFailCnt: before?.lockYn && !r.lockYn ? 0 : r.loginFailCnt,
        updDt: now,
      };
      modifiedById.set(clean.userId, clean);
      modified += 1;
      nextRows.push({ ...clean, _rowId: r._rowId, _status: "" });
    }

    // 비밀번호(pwd)·비밀번호 변경일은 grid 에서 다루지 않으므로 저장소의 값을 그대로 둔다.
    // 잠금을 "정상"으로 바꾼 행은 잠금을 풀고 실패 횟수를 0으로 한다 (R-028)
    const released = (u: UserMst, m: UserMst) => u.lockYn && !m.lockYn;
    setUsers(
      users
        .filter((u) => !deletedIds.has(u.userId))
        .map((u) => {
          const m = modifiedById.get(u.userId);
          if (!m) return u;
          return released(u, m)
            ? {
                ...u,
                userNm: m.userNm,
                grpCd: m.grpCd,
                lockYn: false,
                loginFailCnt: 0,
                updDt: m.updDt,
              }
            : { ...u, userNm: m.userNm, grpCd: m.grpCd, updDt: m.updDt };
        }),
    );
    setRows(nextRows);
    setErrorRowIds(new Set());
    setMessage({
      type: "info",
      text: `저장했습니다. (수정 ${modified}건, 삭제 ${deleted}건)`,
    });
  }, [grid.hasChanges, rows, users, setUsers, setRows, setErrorRowIds]);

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
          아이디/이름/이메일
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
          {sortedGroups.map((g) => (
            <option key={g.grpCd} value={g.grpCd}>
              {g.grpNm}
            </option>
          ))}
        </select>
        <label className={styles.searchLabel} htmlFor="lockFilter">
          잠금
        </label>
        <select
          id="lockFilter"
          className={styles.searchSelect}
          value={lockFilter}
          onChange={(e) => setLockFilter(e.target.value as LockFilter)}
        >
          <option value="ALL">전체</option>
          <option value="LOCKED">잠김</option>
          <option value="NORMAL">정상</option>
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
