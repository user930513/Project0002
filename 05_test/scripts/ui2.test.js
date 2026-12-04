// T-008/T-012 화면 테스트 2: TS-07 ~ TS-12 (Playwright). T-012: 사용자 관리 컬럼·아이디 검색, 코드값 칸, 정수 편집기(R-030)
const { psql, reset, api, login, signup, uid, Recorder } = require('./lib');
const U = require('./ui');
const R = new Recorder('ui2');
const B = U.BASE;
const MSG_UNSAVED = '저장하지 않은 변경 사항이 있습니다. 이동할까요?';
const snapAll = () => ['user_mst', 'role_mst', 'user_grp', 'menu_mst', 'menu_dtl', 'menu_user_role', 'cd_mst', 'cd_dtl'].map((t) => psql(`SELECT * FROM ${t} ORDER BY 1,2`)).join('\n');
async function run(id, desc, fn) {
  try { await fn(); } catch (e) { R.check(id, desc, false, 'EXCEPTION ' + String(e.message).slice(0, 400)); }
}
const path = (p) => new URL(p.url()).pathname;

(async () => {
  reset();
  const browser = await U.chromium.launch();
  const admin = await login('admin', 'admin1234');
  // 준비 데이터
  await signup('테스트일', 'testu1', 'password1', 'u1@test.com');
  await signup('삭제대상', 'deluser', 'password1');
  await api(admin, 'POST', '/api/groups/save', { created: [{ grpCd: 'OFF_GRP', grpNm: '미사용그룹', roleCd: 'USER', sortOrd: 5, useYn: false, rmk: '' }], updated: [], deleted: [] });
  await api(admin, 'POST', '/api/roles/save', { created: [{ roleCd: 'OFF_ROLE', roleNm: '미사용롤', roleLvl: 1, sortOrd: 5, useYn: false, rmk: '' }], updated: [], deleted: [] });

  const a = await U.newPage(browser);
  await U.uiLogin(a, 'admin', 'admin1234');

  // ================= TS-07 사용자 관리 =================
  await run('TC-07-01', '사용자 조회', async () => {
    await U.gotoGrid(a, '/users');
    const heads = await a.locator('main .ag-header-cell-text').allInnerTexts();
    const rs = await U.rows(a, 0);
    const u1 = rs.find((r) => r.cells.loginId === 'testu1')?.cells || {};
    const dl = rs.find((r) => r.cells.loginId === 'deluser')?.cells || {};
    R.check('TC-07-01', '사용자 관리 컬럼: 상태·아이디·이메일·이름·그룹·잠금·실패횟수·비밀번호변경일·등록일시·수정일시, 비밀번호 없음, 3명 조회, 그룹은 그룹명, 잠금 "정상"·실패횟수 0, 이메일 없는 사용자는 빈 칸', heads.join() === '상태,아이디,이메일,이름,그룹,잠금,실패횟수,비밀번호변경일,등록일시,수정일시' && rs.length === 3 && u1.grpCd === '기본 그룹' && u1.email === 'u1@test.com' && u1.lockYn === '정상' && u1.loginFailCnt === '0' && u1.pwdChgDt !== '' && dl.email === '', { heads, rs: rs.map((r) => r.cells) });
    R.check('TC-07-07', '사용자 관리에 [행 추가] 버튼 없음', !(await U.hasBtn(a, 0, '행 추가')) && (await U.hasBtn(a, 0, '저장')));
  });
  await run('TC-07-03', '그룹 목록', async () => {
    const opts = await a.locator('#grpFilter option').allInnerTexts();
    const idx = await U.rowIdx(a, 0, 'loginId', 'testu1');
    await U.cell(a, 0, idx, 'grpCd').dblclick(); await U.W(a, 400);
    const gopts = await U.selectOptions(a);
    await a.keyboard.press('Escape'); await U.W(a, 300);
    R.check('TC-07-03', '검색 조건 그룹 목록에는 미사용 그룹 포함, grid 그룹 선택 목록에는 사용 그룹만', opts.includes('미사용그룹') && opts.includes('전체') && !gopts.includes('미사용그룹') && gopts.includes('기본 그룹') && gopts.includes('관리자 그룹'), { opts, gopts });
  });
  await run('TC-07-02', '사용자 검색', async () => {
    const q = async () => { await a.getByRole('button', { name: '조회' }).click(); await U.W(a, 1000); return (await U.rows(a, 0)).map((r) => r.cells.loginId).sort(); };
    await a.fill('#keyword', 'u1@'); const r1 = await q();
    await a.fill('#keyword', '홍길'); const r2 = await q();
    await a.fill('#keyword', 'DELUS'); const r5 = await q();
    await a.fill('#keyword', ''); await a.selectOption('#grpFilter', 'DEFAULT'); const r3 = await q();
    await a.selectOption('#grpFilter', 'OFF_GRP'); const r4 = (await q()).length;
    await a.selectOption('#grpFilter', 'ALL'); await q();
    R.check('TC-07-02', '검색: 이메일(u1@)·이름(홍길)·아이디 대문자(DELUS) 부분 일치(대소문자 무시), 그룹(기본 그룹 2명, 미사용그룹 0명)', r1.join() === 'testu1' && r2.join() === 'admin' && r5.join() === 'deluser' && r3.join() === 'deluser,testu1' && r4 === 0, { r1, r2, r5, r3, r4 });
  });
  await run('TC-07-04', '이름·그룹 수정 저장', async () => {
    await U.gotoGrid(a, '/users');
    const i = await U.rowIdx(a, 0, 'loginId', 'testu1');
    const upd0 = psql("SELECT upd_dt FROM user_mst WHERE login_id='testu1'");
    await U.editText(a, 0, i, 'userNm', '테스트일수정');
    const st = (await U.rows(a, 0))[i].cells._status;
    await U.editSelect(a, 0, i, 'grpCd', '관리자 그룹');
    await U.btn(a, 0, '저장'); await U.W(a, 600);
    const db = psql("SELECT user_nm||'/'||grp_cd FROM user_mst WHERE login_id='testu1'");
    const rs = await U.rows(a, 0);
    R.check('TC-07-04', '이름·그룹 수정 → 상태 "수정" → 저장 → DB 반영, 수정일시 갱신, 상태 표시 사라짐', st === '수정' && db === '테스트일수정/ADMIN_GRP' && psql("SELECT upd_dt FROM user_mst WHERE login_id='testu1'") !== upd0 && rs[i].cells._status === '', { st, db, msg: await U.alertText(a, 0), row: rs[i].cells });
  });
  await run('TC-07-06', '사용자 삭제', async () => {
    await U.clickRow(a, 0, 'loginId', 'deluser');
    await U.btn(a, 0, '행 삭제');
    const i = await U.rowIdx(a, 0, 'loginId', 'deluser');
    const st = (await U.rows(a, 0))[i].cells._status;
    await U.btn(a, 0, '저장'); await U.W(a, 600);
    R.check('TC-07-06', '다른 사용자 행 삭제 → 상태 "삭제" → 저장 → DB에서 삭제, grid에서 사라짐', st === '삭제' && psql("SELECT count(*) FROM user_mst WHERE login_id='deluser'") === '0' && (await U.rowIdx(a, 0, 'loginId', 'deluser')) === -1, st);
  });
  await run('TC-07-08', '이름 검증', async () => {
    await U.gotoGrid(a, '/users');
    const before = snapAll();
    const i = await U.rowIdx(a, 0, 'loginId', 'testu1');
    const len = await U.typeLen(a, 0, i, 'userNm', 'x'.repeat(101));
    await U.editText(a, 0, i, 'userNm', '');
    await U.btn(a, 0, '저장');
    const m1 = await U.alertText(a, 0);
    const errRow = (await U.rows(a, 0))[i].cls.includes('row-error');
    R.check('TC-07-08', '이름 빈 값 → 저장 안 함, 오류 행 표시·알림, DB 변경 없음', m1.includes('이름') && errRow && before === snapAll(), { m1, errRow });
    R.check('TC-07-08b', '이름에 101자 입력 → 100자까지만 입력됨(최대 100자)', len.len === 100, len);
  });
  await run('TC-07-09', '본인 삭제 금지(화면)', async () => {
    a.dialogAnswer = 'accept';
    await U.gotoGrid(a, '/users');
    a.dialogAnswer = 'dismiss';
    const before = snapAll();
    await U.clickRow(a, 0, 'loginId', 'admin');
    await U.btn(a, 0, '행 삭제');
    const i = await U.rowIdx(a, 0, 'loginId', 'admin');
    const st = (await U.rows(a, 0))[i].cells._status;
    const m0 = await U.alertText(a, 0);
    await U.btn(a, 0, '저장');
    const m1 = await U.alertText(a, 0);
    R.check('TC-07-09', '본인 행 삭제 시도 → 화면에서 막힘(삭제 표시 안 됨 또는 저장 거절), DB 변경 없음', before === snapAll() && (st !== '삭제' || m1.length > 0), { st, m0, m1 });
  });
  await run('TC-07-10', '본인 그룹 변경 금지(화면)', async () => {
    a.dialogAnswer = 'accept';
    await U.gotoGrid(a, '/users');
    a.dialogAnswer = 'dismiss';
    const i = await U.rowIdx(a, 0, 'loginId', 'admin');
    const e = await U.opensEditor(a, 0, i, 'grpCd');
    const j = await U.rowIdx(a, 0, 'loginId', 'testu1');
    const e2 = await U.opensEditor(a, 0, j, 'grpCd');
    R.check('TC-07-10', '본인 행의 그룹 셀은 편집기가 열리지 않음(다른 사용자 행은 열림)', !e && e2, { own: e, other: e2 });
  });

  // ================= TS-08 코드 관리 =================
  await run('TC-08-01', '마스터-디테일', async () => {
    a.dialogAnswer = 'accept';
    await U.gotoGrid(a, '/codes');
    a.dialogAnswer = 'dismiss';
    const disabled0 = await U.sec(a, 1).getByRole('button', { name: '행 추가' }).isDisabled();
    await U.clickRow(a, 0, 'cd', 'REGION');
    const t = await U.title(a, 1);
    const rs = await U.rows(a, 1);
    const heads = await U.sec(a, 0).locator('.ag-header-cell-text').allInnerTexts();
    const dheads = await U.sec(a, 1).locator('.ag-header-cell-text').allInnerTexts();
    R.check('TC-16-07a', '코드 관리 아래 grid 컬럼: 상태·상세코드·상세코드명·코드값·정렬순서·사용여부·비고 (SCR-005, D-032)', dheads.join() === '상태,상세코드,상세코드명,코드값,정렬순서,사용여부,비고', dheads);
    R.check('TC-08-02', '코드 미선택 시 상세코드 [행 추가] 비활성', disabled0);
    R.check('TC-08-01', '코드 REGION 선택 → 아래 grid에 상세코드 6건, 제목 "상세코드 : 지역", 컬럼 상태·코드·코드명·정렬순서·사용여부·비고', t.includes('상세코드 : 지역') && rs.length === 6 && rs[0].cells.dtlCd === 'SEOUL' && heads.join() === '상태,코드,코드명,정렬순서,사용여부,비고', { t, n: rs.length, heads });
    R.check('TC-08-10', '기존 코드 행의 코드 셀은 편집 불가', !(await U.opensEditor(a, 0, await U.rowIdx(a, 0, 'cd', 'REGION'), 'cd')));
  });
  await run('TC-08-04', '코드 CRUD(화면)', async () => {
    await U.btn(a, 0, '행 추가');
    let rs = await U.rows(a, 0);
    const top = rs[0].cells._status === '신규';
    R.check('TC-12-01', '행 추가 → grid 맨 위에 빈 행, 상태 "신규"', top && rs[0].cells.cd === '', rs[0].cells);
    await U.cell(a, 0, 0, '_status').click(); await U.W(a, 500);
    const dis = await U.sec(a, 1).getByRole('button', { name: '행 추가' }).isDisabled();
    R.check('TC-08-03', '저장 안 된 신규 코드 선택 상태 → 상세코드 [행 추가] 비활성', dis);
    R.check('TC-08-10b', '신규 행의 코드 셀은 편집 가능', await U.opensEditor(a, 0, 0, 'cd'));
    await U.editText(a, 0, 0, 'cd', 'UI_CODE');
    await U.editText(a, 0, 0, 'cdNm', '화면코드');
    await U.editText(a, 0, 0, 'sortOrd', '7');
    await U.editText(a, 0, 0, 'rmk', '비고1');
    await U.btn(a, 0, '저장'); await U.W(a, 600);
    R.check('TC-08-04a', '코드 신규 입력 → 저장 → DB 생성', psql("SELECT cd_nm||'/'||sort_ord||'/'||use_yn||'/'||rmk FROM cd_mst WHERE cd='UI_CODE'") === '화면코드/7/true/비고1', await U.alertText(a, 0));
    await U.clickRow(a, 0, 'cd', 'UI_CODE');
    const en = !(await U.sec(a, 1).getByRole('button', { name: '행 추가' }).isDisabled());
    // 상세 추가
    await U.btn(a, 1, '행 추가');
    await U.editText(a, 1, 0, 'dtlCd', 'D1'); await U.editText(a, 1, 0, 'dtlCdNm', '상세1');
    await U.btn(a, 1, '행 추가');
    await U.editText(a, 1, 0, 'dtlCd', 'D2'); await U.editText(a, 1, 0, 'dtlCdNm', '상세2');
    await U.btn(a, 1, '저장'); await U.W(a, 600);
    R.check('TC-08-05a', '저장된 코드 선택 → 상세 [행 추가] 활성, 상세 2건 입력·저장 → DB 생성', en && psql("SELECT string_agg(dtl_cd, ',' ORDER BY dtl_cd) FROM cd_dtl WHERE cd='UI_CODE'") === 'D1,D2', await U.alertText(a, 1));
    // 상세 수정·삭제
    let i = await U.rowIdx(a, 1, 'dtlCd', 'D1');
    await U.editText(a, 1, i, 'dtlCdNm', '상세1수정');
    const st = (await U.rows(a, 1))[i].cells._status;
    await U.clickRow(a, 1, 'dtlCd', 'D2'); await U.btn(a, 1, '행 삭제');
    await U.btn(a, 1, '저장'); await U.W(a, 600);
    R.check('TC-08-05b', '상세 수정(상태 "수정")·삭제 → 저장 → DB 반영', st === '수정' && psql("SELECT string_agg(dtl_cd||':'||dtl_cd_nm, ',') FROM cd_dtl WHERE cd='UI_CODE'") === 'D1:상세1수정', { st, msg: await U.alertText(a, 1) });
    // 상세 중복
    await U.btn(a, 1, '행 추가');
    await U.editText(a, 1, 0, 'dtlCd', 'D1'); await U.editText(a, 1, 0, 'dtlCdNm', '중복');
    const b0 = snapAll();
    await U.btn(a, 1, '저장');
    const m = await U.alertText(a, 1);
    R.check('TC-08-07', '같은 코드 안 상세코드 중복(D1) → 저장 안 함, 오류 표시, DB 변경 없음', m.length > 0 && b0 === snapAll() && (await U.rows(a, 1))[0].cls.includes('row-error'), m);
    await U.btn(a, 1, '행 삭제'); // 신규 행 → 바로 없어짐 (선택된 행)
    const n = (await U.rows(a, 1)).length;
    R.check('TC-12-03b', '신규 행 선택 후 [행 삭제] → 바로 없어짐', n === 1 && (await U.rows(a, 1))[0].cells.dtlCd === 'D1', (await U.rows(a, 1)).map((r) => r.cells));
    // 하위 있는 코드 삭제 금지
    const b1 = snapAll();
    await U.clickRow(a, 0, 'cd', 'UI_CODE'); await U.btn(a, 0, '행 삭제');
    i = await U.rowIdx(a, 0, 'cd', 'UI_CODE');
    const st2 = (await U.rows(a, 0))[i].cells._status;
    const m0 = await U.alertText(a, 0);
    await U.btn(a, 0, '저장');
    const m2 = await U.alertText(a, 0);
    R.check('TC-08-08', '상세코드가 있는 코드 삭제 → 화면에서 막힘(삭제 표시 안 됨 또는 저장 거절 메시지), DB 변경 없음', b1 === snapAll() && (st2 !== '삭제' || m2.length > 0), { st2, m0, m2 });
  });
  await run('TC-08-04c', '코드 수정·삭제', async () => {
    a.dialogAnswer = 'accept';
    await U.gotoGrid(a, '/codes');
    a.dialogAnswer = 'dismiss';
    await U.clickRow(a, 0, 'cd', 'UI_CODE');
    await U.clickRow(a, 1, 'dtlCd', 'D1'); await U.btn(a, 1, '행 삭제'); await U.btn(a, 1, '저장');
    let i = await U.rowIdx(a, 0, 'cd', 'UI_CODE');
    await U.editText(a, 0, i, 'cdNm', '화면코드수정');
    await U.editSelect(a, 0, i, 'useYn', '미사용');
    await U.btn(a, 0, '저장'); await U.W(a, 600);
    const v = psql("SELECT cd_nm||'/'||use_yn FROM cd_mst WHERE cd='UI_CODE'");
    await U.clickRow(a, 0, 'cd', 'UI_CODE'); await U.btn(a, 0, '행 삭제');
    i = await U.rowIdx(a, 0, 'cd', 'UI_CODE');
    const st = (await U.rows(a, 0))[i].cells._status;
    await U.btn(a, 0, '저장'); await U.W(a, 600);
    R.check('TC-08-04b', '코드 이름·사용여부 수정 저장 → DB 반영, 상세 없는 코드 삭제(상태 "삭제") 저장 → DB 삭제', v === '화면코드수정/false' && st === '삭제' && psql("SELECT count(*) FROM cd_mst WHERE cd='UI_CODE'") === '0', { v, st });
  });
  await run('TC-08-06', '코드 검증(화면)', async () => {
    a.dialogAnswer = 'accept';
    await U.gotoGrid(a, '/codes');
    a.dialogAnswer = 'dismiss';
    const b0 = snapAll();
    await U.btn(a, 0, '행 추가');
    await U.btn(a, 0, '저장');
    const m1 = await U.alertText(a, 0);
    const e1 = (await U.rows(a, 0))[0].cls.includes('row-error');
    await U.editText(a, 0, 0, 'cd', 'REGION'); await U.editText(a, 0, 0, 'cdNm', '중복');
    await U.btn(a, 0, '저장');
    const m2 = await U.alertText(a, 0);
    R.check('TC-12-04', '저장 전 검증: 필수(코드·코드명 빈 신규 행)·중복(REGION) → 저장 안 함, 오류 행 표시·"1행" 알림, DB 변경 없음', m1.includes('1행') && e1 && m2.includes('1행') && b0 === snapAll(), { m1, m2, e1 });
    await U.editText(a, 0, 0, 'cd', 'OKCODE');
    const l1 = await U.typeLen(a, 0, 0, 'cd', 'C'.repeat(51));
    const l2 = await U.typeLen(a, 0, 0, 'cdNm', 'n'.repeat(101));
    const l3 = await U.typeLen(a, 0, 0, 'rmk', 'r'.repeat(501));
    R.check('TC-08-06', '길이: 코드 51자→50자, 코드명 101자→100자, 비고 501자→500자까지만 입력됨', l1.len === 50 && l2.len === 100 && l3.len === 500, { l1, l2, l3 });
    const v = await U.typeKeys(a, 0, 0, 'sortOrd', 'abc');
    R.check('TC-12-04b', '정렬순서 편집기에 "abc" 키 입력 → 들어가지 않음 (R-030, 화면 설계 6장 7항)', v === '', { v });
    await U.btn(a, 0, '행 삭제');
    if (psql("SELECT count(*) FROM cd_mst WHERE cd='OKCODE'") === '1') await api(admin, 'POST', '/api/codes/save', { created: [], updated: [], deleted: [{ cd: 'OKCODE' }] });
  });
  await run('TC-08-09', '미저장 상세 + 다른 코드 선택', async () => {
    a.dialogAnswer = 'accept';
    await U.gotoGrid(a, '/codes');
    a.dialogAnswer = 'dismiss';
    await U.clickRow(a, 0, 'cd', 'REGION');
    await U.editText(a, 1, 0, 'dtlCdNm', '서울변경');
    a.dialogs = [];
    await U.clickRow(a, 0, 'cd', 'USER_STATUS');
    const t1 = await U.title(a, 1);
    const kept = (await U.rows(a, 1))[0].cells.dtlCdNm;
    const d1 = [...a.dialogs];
    a.dialogs = []; a.dialogAnswer = 'accept';
    await U.clickRow(a, 0, 'cd', 'USER_STATUS');
    const t2 = await U.title(a, 1);
    a.dialogAnswer = 'dismiss';
    R.check('TC-08-09', `상세 미저장 변경 + 다른 코드 선택 → "${MSG_UNSAVED}", 취소 시 지역 유지(변경 유지), 확인 시 이동`, d1[0] === MSG_UNSAVED && t1.includes('지역') && kept === '서울변경' && a.dialogs[0] === MSG_UNSAVED && t2.includes('사용자 상태'), { d1, t1, kept, t2 });
    R.check('TC-08-12', '이동 후 DB의 상세코드명은 그대로(서울)', psql("SELECT dtl_cd_nm FROM cd_dtl WHERE cd='REGION' AND dtl_cd='SEOUL'") === '서울');
  });
  await run('TC-12-07', '조회 시 확인', async () => {
    a.dialogAnswer = 'accept';
    await U.gotoGrid(a, '/codes');
    a.dialogAnswer = 'dismiss';
    await U.editText(a, 0, 0, 'cdNm', '변경중');
    a.dialogs = [];
    await a.getByRole('button', { name: '조회' }).click(); await U.W(a, 800);
    const kept = (await U.rows(a, 0))[0].cells;
    const d1 = [...a.dialogs];
    a.dialogs = []; a.dialogAnswer = 'accept';
    await a.getByRole('button', { name: '조회' }).click(); await U.W(a, 1000);
    const after = (await U.rows(a, 0))[0].cells;
    a.dialogAnswer = 'dismiss';
    R.check('TC-12-07', '미저장 변경 + [조회] → 확인 창, 취소 시 변경 유지, 확인 시 DB 값으로 다시 조회', d1.length === 1 && kept.cdNm === '변경중' && kept._status === '수정' && a.dialogs.length === 1 && after.cdNm === psql("SELECT cd_nm FROM cd_mst ORDER BY sort_ord, cd LIMIT 1") && after._status === '', { d1, kept, ad: a.dialogs, after });
  });
  await run('TC-12-08', 'D-021', async () => {
    await U.gotoGrid(a, '/codes');
    await U.clickRow(a, 0, 'cd', 'PAY_METHOD');
    const i = await U.rowIdx(a, 0, 'cd', 'PAY_METHOD');
    await U.editText(a, 0, i, 'cdNm', '결제 수단D021');
    await U.btn(a, 0, '저장'); await U.W(a, 600);
    await U.navTo(a, '시스템 관리', '사용자 관리');
    await U.navTo(a, '기준정보', '코드 관리');
    const rs = (await U.rows(a, 0)).map((r) => r.cells.cd + ':' + r.cells.cdNm + ':' + r.cells._status);
    const db = psql("SELECT string_agg(cd||':'||cd_nm||':', ',' ORDER BY sort_ord, cd) FROM cd_mst");
    R.check('TC-12-08', '저장 후 다른 화면(사용자 관리) 다녀오기 → 코드 grid가 DB와 같음(D-021)', rs.join(',') === db, { rs, db });
    // 미저장 변경 버리고 다녀오기
    await U.editText(a, 0, 0, 'cdNm', '버릴변경');
    a.dialogAnswer = 'accept';
    await U.navTo(a, '시스템 관리', '사용자 관리');
    a.dialogAnswer = 'dismiss';
    await U.navTo(a, '기준정보', '코드 관리');
    const rs2 = (await U.rows(a, 0)).map((r) => r.cells.cd + ':' + r.cells.cdNm + ':' + r.cells._status);
    R.check('TC-12-08b', '미저장 변경을 버리고(확인) 다녀오기 → grid가 DB와 같음', rs2.join(',') === db, rs2);
  });

  // ================= TS-09 그룹 관리 =================
  await run('TC-09-01', '그룹 추가(화면)', async () => {
    await U.gotoGrid(a, '/groups');
    await U.btn(a, 0, '행 추가');
    await U.cell(a, 0, 0, '_status').click(); await U.W(a, 600);
    const t = await U.sec(a, 1).innerText();
    const n = (await U.rows(a, 1)).length;
    R.check('TC-09-08', '저장 안 된 신규 그룹 선택 → 아래 grid 비움, "그룹을 먼저 저장하세요."', n === 0 && t.includes('그룹을 먼저 저장하세요.'), { n, t: t.slice(0, 200) });
    await U.editText(a, 0, 0, 'grpCd', 'UI_GRP');
    await U.editText(a, 0, 0, 'grpNm', '화면그룹');
    await U.cell(a, 0, 0, 'roleCd').dblclick(); await U.W(a, 400);
    const ropts = await U.selectOptions(a);
    await a.keyboard.press('Escape'); await U.W(a, 300);
    R.check('TC-09-03', '그룹 롤 선택 목록: 사용 롤만(관리자·일반), 미사용 롤 없음', ropts.includes('관리자') && ropts.includes('일반') && !ropts.includes('미사용롤'), ropts);
    await U.editSelect(a, 0, 0, 'roleCd', '일반');
    await U.btn(a, 0, '저장'); await U.W(a, 600);
    R.check('TC-09-01a', '그룹 신규(코드·이름·롤) 저장 → DB 생성', psql("SELECT grp_nm||'/'||role_cd FROM user_grp WHERE grp_cd='UI_GRP'") === '화면그룹/USER', await U.alertText(a, 0));
  });
  await run('TC-09-04', '권한 체크', async () => {
    await U.clickRow(a, 0, 'grpCd', 'UI_GRP');
    const t = await U.title(a, 1);
    let rs = await U.rows(a, 1);
    const scope = rs.map((r) => r.cells.menuUrl).join();
    const iu = rs.findIndex((r) => r.cells.menuUrl === '/users');
    await U.clickChk(a, 1, rs[iu].idx, 'saveYn');
    const c1 = await U.chk(a, 1, rs[iu].idx, 'readYn');
    const s1 = (await U.rows(a, 1))[iu].cells._status;
    const ic = rs.findIndex((r) => r.cells.menuUrl === '/codes');
    await U.clickChk(a, 1, rs[ic].idx, 'saveYn');
    await U.clickChk(a, 1, rs[ic].idx, 'readYn');
    const c2 = await U.chk(a, 1, rs[ic].idx, 'saveYn');
    const ir = rs.findIndex((r) => r.cells.menuUrl === '/roles');
    await U.clickChk(a, 1, rs[ir].idx, 'readYn');
    R.check('TC-09-04a', '저장 체크 → 조회도 켜짐, 상태 "수정"; 조회 끄면 저장도 꺼짐', c1.checked && s1 === '수정' && !c2.checked, { c1, s1, c2 });
    R.check('TC-09-06', '화면 권한 grid: 사용 소메뉴 5개 정렬순(/users,/groups,/roles,/menus,/codes), 제목 "화면 권한 : 화면그룹"', scope === '/users,/groups,/roles,/menus,/codes' && t.includes('화면그룹'), { scope, t });
    await U.btn(a, 1, '저장'); await U.W(a, 600);
    const db = psql("SELECT string_agg(menu_dtl_cd||':'||read_yn||'/'||save_yn, ',' ORDER BY menu_dtl_cd) FROM menu_user_role WHERE grp_cd='UI_GRP' AND (read_yn OR save_yn)");
    R.check('TC-09-04b', '[저장] → DB: 사용자 관리 조회·저장, 롤 관리 조회, 코드 관리 없음', db === 'ROLE:true/false,USER:true/true', { db, msg: await U.alertText(a, 1) });
  });
  await run('TC-09-13', '미저장 권한 + 다른 그룹', async () => {
    let rs = await U.rows(a, 1);
    await U.clickChk(a, 1, rs.find((r) => r.cells.menuUrl === '/menus').idx, 'readYn');
    a.dialogs = [];
    await U.clickRow(a, 0, 'grpCd', 'DEFAULT');
    const t1 = await U.title(a, 1);
    const d1 = [...a.dialogs];
    a.dialogAnswer = 'accept'; a.dialogs = [];
    await U.clickRow(a, 0, 'grpCd', 'DEFAULT');
    const t2 = await U.title(a, 1);
    a.dialogAnswer = 'dismiss';
    R.check('TC-09-13', '권한 미저장 변경 + 다른 그룹 선택 → 확인 창, 취소 시 유지, 확인 시 이동', d1[0] === MSG_UNSAVED && t1.includes('화면그룹') && t2.includes('기본 그룹'), { d1, t1, t2 });
  });
  await run('TC-09-07', '최고 레벨 잠금', async () => {
    await U.clickRow(a, 0, 'grpCd', 'ADMIN_GRP');
    const rs = await U.rows(a, 1);
    const states = [];
    for (const r of rs) states.push((await U.chk(a, 1, r.idx, 'readYn')).disabled && (await U.chk(a, 1, r.idx, 'saveYn')).disabled);
    const t = await U.sec(a, 1).innerText();
    R.check('TC-09-07', '최고 레벨 그룹 선택 → 체크박스 모두 잠금, 아래 [저장] 숨김, "최고 레벨 롤이라 모든 화면을 쓸 수 있습니다."', rs.length === 5 && states.every(Boolean) && !(await U.hasBtn(a, 1, '저장')) && t.includes('최고 레벨 롤이라 모든 화면을 쓸 수 있습니다.'), { n: rs.length, states, t: t.slice(0, 200) });
  });
  await run('TC-09-09', '삭제 제한(화면)', async () => {
    for (const [id, g, desc] of [['TC-09-09a', 'DEFAULT', '기본 그룹(DEFAULT, 사용자 있음)'], ['TC-09-11a', 'ADMIN_GRP', '본인 그룹(ADMIN_GRP)']]) {
      a.dialogAnswer = 'accept';
      await U.gotoGrid(a, '/groups');
      a.dialogAnswer = 'dismiss';
      const b0 = snapAll();
      await U.clickRow(a, 0, 'grpCd', g); await U.btn(a, 0, '행 삭제');
      const st = (await U.rows(a, 0))[await U.rowIdx(a, 0, 'grpCd', g)].cells._status;
      const m0 = await U.alertText(a, 0);
      await U.btn(a, 0, '저장');
      const m1 = await U.alertText(a, 0);
      R.check(id, `${desc} 삭제 → 화면에서 막힘(삭제 표시 안 됨 또는 저장 거절), DB 변경 없음`, b0 === snapAll() && (st !== '삭제' || m1.length > 0), { st, m0, m1 });
    }
    // DEFAULT 비우고 삭제
    for (const id of psql("SELECT user_id FROM user_mst WHERE grp_cd='DEFAULT'").split('\n').filter(Boolean)) await api(admin, 'POST', '/api/users/save', { updated: [{ userId: Number(id), userNm: 'mv', grpCd: 'UI_GRP' }], deleted: [] });
    a.dialogAnswer = 'accept';
    await U.gotoGrid(a, '/groups');
    a.dialogAnswer = 'dismiss';
    const b0 = snapAll();
    await U.clickRow(a, 0, 'grpCd', 'DEFAULT'); await U.btn(a, 0, '행 삭제');
    const st = (await U.rows(a, 0))[await U.rowIdx(a, 0, 'grpCd', 'DEFAULT')].cells._status;
    await U.btn(a, 0, '저장');
    const m1 = await U.alertText(a, 0);
    R.check('TC-09-09b', '기본 그룹(DEFAULT, 사용자 0명) 삭제 → 막힘, DB 변경 없음', b0 === snapAll() && (st !== '삭제' || m1.length > 0), { st, m1 });
  });
  await run('TC-09-11', '본인 그룹 롤·사용여부(화면)', async () => {
    a.dialogAnswer = 'accept';
    await U.gotoGrid(a, '/groups');
    a.dialogAnswer = 'dismiss';
    const b0 = snapAll();
    const i = await U.rowIdx(a, 0, 'grpCd', 'ADMIN_GRP');
    const eRole = await U.opensEditor(a, 0, i, 'roleCd');
    const eUse = await U.opensEditor(a, 0, i, 'useYn');
    let m = '';
    if (eUse) { await U.editSelect(a, 0, i, 'useYn', '미사용'); await U.btn(a, 0, '저장'); m = await U.alertText(a, 0); }
    R.check('TC-09-11b', '본인 그룹: 롤 셀 편집 불가, 사용여부 "미사용" 불가(편집 불가 또는 저장 거절), DB 변경 없음', !eRole && b0 === snapAll() && (!eUse || m.length > 0), { eRole, eUse, m });
  });
  await run('TC-09-12', '본인 그룹 그룹 관리 저장 권한(화면)', async () => {
    await api(admin, 'POST', '/api/groups/save', { created: [{ grpCd: 'MGR_GRP', grpNm: '그룹관리자', roleCd: 'USER', sortOrd: 6, useYn: true, rmk: '' }], updated: [], deleted: [] });
    await api(admin, 'POST', '/api/groups/MGR_GRP/menus/save', { updated: [{ menuCd: 'SYS', menuDtlCd: 'GRP', readYn: true, saveYn: true }] });
    await signup('그룹관리자', 'mgruser', 'password1');
    await api(admin, 'POST', '/api/users/save', { updated: [{ userId: uid('mgruser'), userNm: '그룹관리자', grpCd: 'MGR_GRP' }], deleted: [] });
    const g = await U.newPage(browser);
    await U.uiLogin(g, 'mgruser', 'password1');
    await U.gotoGrid(g, '/groups');
    await U.clickRow(g, 0, 'grpCd', 'MGR_GRP');
    const rs = await U.rows(g, 1);
    const gi = rs.find((r) => r.cells.menuUrl === '/groups').idx;
    const before = await U.chk(g, 1, gi, 'saveYn');
    const b0 = snapAll();
    let m = '';
    if (!before.disabled) { await U.clickChk(g, 1, gi, 'saveYn'); m = await U.sec(g, 1).innerText(); }
    const after = await U.chk(g, 1, gi, 'saveYn');
    await U.clickChk(g, 1, gi, 'readYn');
    const afterR = await U.chk(g, 1, gi, 'readYn');
    if (await U.hasBtn(g, 1, '저장')) await U.btn(g, 1, '저장');
    R.check('TC-09-12', '본인 그룹의 "그룹 관리" 저장(및 조회) 체크를 끌 수 없음(잠금 또는 안내), DB 변경 없음', b0 === snapAll() && (before.disabled || (after.checked && afterR.checked && m.includes('끌 수 없습니다'))), { before, after, afterR, m: m.slice(0, 120) });
    await g.context().close();
  });
  await run('TC-09-02', '그룹 검증(화면)', async () => {
    a.dialogAnswer = 'accept';
    await U.gotoGrid(a, '/groups');
    a.dialogAnswer = 'dismiss';
    const b0 = snapAll();
    await U.btn(a, 0, '행 추가');
    await U.btn(a, 0, '저장');
    const m1 = await U.alertText(a, 0);
    await U.editText(a, 0, 0, 'grpCd', 'DEFAULT'); await U.editText(a, 0, 0, 'grpNm', 'x'); await U.editSelect(a, 0, 0, 'roleCd', '일반');
    await U.btn(a, 0, '저장');
    const m2 = await U.alertText(a, 0);
    R.check('TC-09-02', '그룹 필수(코드·이름·롤) 누락, 그룹코드 중복(DEFAULT) → 저장 안 함, 오류 행 알림, DB 변경 없음', m1.includes('1행') && m2.includes('1행') && b0 === snapAll(), { m1, m2 });
    await U.btn(a, 0, '행 삭제');
  });

  // ================= TS-10 롤 관리 =================
  await run('TC-10-01', '롤 CRUD(화면)', async () => {
    await U.gotoGrid(a, '/roles');
    const heads = await a.locator('main .ag-header-cell-text').allInnerTexts();
    await U.btn(a, 0, '행 추가');
    await U.editText(a, 0, 0, 'roleCd', 'UI_ROLE'); await U.editText(a, 0, 0, 'roleNm', '화면롤'); await U.editText(a, 0, 0, 'roleLvl', '3');
    await U.btn(a, 0, '저장'); await U.W(a, 600);
    const c = psql("SELECT role_nm||'/'||role_lvl FROM role_mst WHERE role_cd='UI_ROLE'");
    let i = await U.rowIdx(a, 0, 'roleCd', 'UI_ROLE');
    await U.editText(a, 0, i, 'roleLvl', '5'); await U.btn(a, 0, '저장'); await U.W(a, 600);
    const u = psql("SELECT role_lvl FROM role_mst WHERE role_cd='UI_ROLE'");
    await U.clickRow(a, 0, 'roleCd', 'UI_ROLE'); await U.btn(a, 0, '행 삭제'); await U.btn(a, 0, '저장'); await U.W(a, 600);
    R.check('TC-10-01', '롤 컬럼(상태·롤코드·롤명·레벨·정렬순서·사용여부·비고), 추가·수정·삭제 저장 → DB 반영', heads.join() === '상태,롤코드,롤명,레벨,정렬순서,사용여부,비고' && c === '화면롤/3' && u === '5' && psql("SELECT count(*) FROM role_mst WHERE role_cd='UI_ROLE'") === '0', { heads, c, u });
  });
  await run('TC-10-02', '레벨 검증(화면)', async () => {
    a.dialogAnswer = 'accept';
    await U.gotoGrid(a, '/roles');
    a.dialogAnswer = 'dismiss';
    const b0 = snapAll();
    await U.btn(a, 0, '행 추가');
    await U.editText(a, 0, 0, 'roleCd', 'LV'); await U.editText(a, 0, 0, 'roleNm', 'x');
    const res = {};
    for (const v of ['0', '10']) {
      await U.editText(a, 0, 0, 'roleLvl', v);
      const shown = (await U.rows(a, 0))[0].cells.roleLvl;
      await U.btn(a, 0, '저장');
      res[v] = { shown, m: await U.alertText(a, 0) };
    }
    R.check('TC-10-02', '레벨 0·10 → 저장 안 함(오류 행 알림), DB 변경 없음', b0 === snapAll() && Object.values(res).every((x) => x.m.includes('1행')), res);
    // T-012: R-030으로 소수점·부호는 입력부터 막힘 (1차 TC-10-02b 참고 → D-031·R-030으로 판정)
    const typed = await U.typeKeys(a, 0, 0, 'roleLvl', '1.5', true);
    const shown = (await U.rows(a, 0))[0].cells.roleLvl;
    await U.btn(a, 0, '저장');
    const m = await U.alertText(a, 0);
    const db = psql("SELECT role_lvl FROM role_mst WHERE role_cd='LV'");
    R.check('TC-10-02b', '레벨에 "1.5" 키 입력 → 소수점은 들어가지 않음(입력값 15), 범위 밖이라 저장 시 오류, DB 변경 없음 (R-030, D-031 ①)', !typed.includes('.') && typed === '15' && m.includes('1행') && db === '' && b0 === snapAll(), { typed, shown, m, db });
    const typedMinus = await U.typeKeys(a, 0, 0, 'roleLvl', '-3');
    R.check('TC-10-02c', '레벨에 "-3" 키 입력 → 부호(-)는 들어가지 않음 (R-030)', typedMinus === '3', typedMinus);
    if (db) await api(admin, 'POST', '/api/roles/save', { created: [], updated: [], deleted: [{ roleCd: 'LV' }] });
  });
  await run('TC-10-04', '사용 중 롤·본인 롤(화면)', async () => {
    a.dialogAnswer = 'accept';
    await U.gotoGrid(a, '/roles');
    a.dialogAnswer = 'dismiss';
    let b0 = snapAll();
    await U.clickRow(a, 0, 'roleCd', 'USER'); await U.btn(a, 0, '행 삭제');
    let st = (await U.rows(a, 0))[await U.rowIdx(a, 0, 'roleCd', 'USER')].cells._status;
    await U.btn(a, 0, '저장');
    let m = await U.alertText(a, 0);
    R.check('TC-10-04', '그룹이 쓰는 롤(USER) 삭제 → 막힘, DB 변경 없음', b0 === snapAll() && (st !== '삭제' || m.length > 0), { st, m });
    a.dialogAnswer = 'accept';
    await U.gotoGrid(a, '/roles');
    a.dialogAnswer = 'dismiss';
    b0 = snapAll();
    await U.clickRow(a, 0, 'roleCd', 'ADMIN'); await U.btn(a, 0, '행 삭제');
    st = (await U.rows(a, 0))[await U.rowIdx(a, 0, 'roleCd', 'ADMIN')].cells._status;
    await U.btn(a, 0, '저장');
    m = await U.alertText(a, 0);
    R.check('TC-10-05a', '본인 롤(ADMIN) 삭제 → 막힘, DB 변경 없음', b0 === snapAll() && (st !== '삭제' || m.length > 0), { st, m });
    a.dialogAnswer = 'accept';
    await U.gotoGrid(a, '/roles');
    a.dialogAnswer = 'dismiss';
    const i = await U.rowIdx(a, 0, 'roleCd', 'ADMIN');
    const eLvl = await U.opensEditor(a, 0, i, 'roleLvl');
    const eUse = await U.opensEditor(a, 0, i, 'useYn');
    let m2 = '';
    if (eLvl) { await U.editText(a, 0, i, 'roleLvl', '8'); await U.btn(a, 0, '저장'); m2 += await U.alertText(a, 0); }
    if (eUse) { a.dialogAnswer = 'accept'; await U.gotoGrid(a, '/roles'); a.dialogAnswer = 'dismiss'; await U.editSelect(a, 0, i, 'useYn', '미사용'); await U.btn(a, 0, '저장'); m2 += ' / ' + await U.alertText(a, 0); }
    R.check('TC-10-05b', '본인 롤 레벨 변경·미사용 → 막힘(편집 불가 또는 저장 거절), DB 변경 없음', b0 === snapAll() && (!eLvl || m2.length > 0) && (!eUse || m2.length > 0), { eLvl, eUse, m2 });
  });

  // ================= TS-11 메뉴 관리 =================
  await run('TC-11-01', '메뉴 CRUD(화면)', async () => {
    a.dialogAnswer = 'accept';
    await U.gotoGrid(a, '/menus');
    a.dialogAnswer = 'dismiss';
    await U.btn(a, 0, '행 추가');
    const dis = await U.sec(a, 1).getByRole('button', { name: '행 추가' }).isDisabled();
    R.check('TC-11-07', '저장 안 된 신규 대메뉴 선택 → 소메뉴 [행 추가] 비활성', dis);
    await U.editText(a, 0, 0, 'menuCd', 'UI_M'); await U.editText(a, 0, 0, 'menuNm', '화면대메뉴'); await U.editText(a, 0, 0, 'sortOrd', '3');
    await U.btn(a, 0, '저장'); await U.W(a, 600);
    await U.clickRow(a, 0, 'menuCd', 'UI_M');
    await U.btn(a, 1, '행 추가');
    await U.editText(a, 1, 0, 'menuDtlCd', 'UI_D'); await U.editText(a, 1, 0, 'menuDtlNm', '화면소메뉴'); await U.editText(a, 1, 0, 'menuUrl', 'no-slash');
    const b0 = snapAll();
    await U.btn(a, 1, '저장');
    const m1 = await U.alertText(a, 1);
    R.check('TC-11-02', '경로가 /로 시작하지 않음 → 저장 안 함, 오류 행 알림, DB 변경 없음', m1.includes('1행') && b0 === snapAll(), m1);
    await U.editText(a, 1, 0, 'menuUrl', '/users');
    await U.btn(a, 1, '저장');
    const m2 = await U.alertText(a, 1);
    R.check('TC-11-02b', '경로 중복(/users, 다른 대메뉴) → 저장 안 함, 오류 알림, DB 변경 없음', m2.length > 0 && b0 === snapAll(), m2);
    await U.editText(a, 1, 0, 'menuUrl', '/ui-screen');
    await U.btn(a, 1, '저장'); await U.W(a, 600);
    R.check('TC-11-01', '대메뉴·소메뉴 추가 저장 → DB 생성', psql("SELECT menu_nm FROM menu_mst WHERE menu_cd='UI_M'") === '화면대메뉴' && psql("SELECT menu_url FROM menu_dtl WHERE menu_cd='UI_M'") === '/ui-screen', await U.alertText(a, 1));
    await api(admin, 'POST', '/api/groups/UI_GRP/menus/save', { updated: [{ menuCd: 'UI_M', menuDtlCd: 'UI_D', readYn: true, saveYn: false }] });
    // 하위 있는 대메뉴 삭제
    let b1 = snapAll();
    await U.clickRow(a, 0, 'menuCd', 'UI_M'); await U.btn(a, 0, '행 삭제');
    const st = (await U.rows(a, 0))[await U.rowIdx(a, 0, 'menuCd', 'UI_M')].cells._status;
    await U.btn(a, 0, '저장');
    const m3 = await U.alertText(a, 0);
    R.check('TC-11-04', '소메뉴 있는 대메뉴 삭제 → 막힘, DB 변경 없음', b1 === snapAll() && (st !== '삭제' || m3.length > 0), { st, m3 });
    a.dialogAnswer = 'accept';
    await U.gotoGrid(a, '/menus');
    a.dialogAnswer = 'dismiss';
    await U.clickRow(a, 0, 'menuCd', 'UI_M');
    await U.clickRow(a, 1, 'menuDtlCd', 'UI_D'); await U.btn(a, 1, '행 삭제'); await U.btn(a, 1, '저장'); await U.W(a, 600);
    await U.clickRow(a, 0, 'menuCd', 'UI_M'); await U.btn(a, 0, '행 삭제'); await U.btn(a, 0, '저장'); await U.W(a, 600);
    R.check('TC-11-01b', '소메뉴 삭제(권한도 삭제) 후 대메뉴 삭제 → DB 반영', psql("SELECT count(*) FROM menu_dtl WHERE menu_cd='UI_M'") === '0' && psql("SELECT count(*) FROM menu_user_role WHERE menu_cd='UI_M'") === '0' && psql("SELECT count(*) FROM menu_mst WHERE menu_cd='UI_M'") === '0');
  });
  await run('TC-11-06', '핵심 화면 보호(화면)', async () => {
    const res = {};
    for (const cd of ['GRP', 'MENU']) {
      a.dialogAnswer = 'accept';
      await U.gotoGrid(a, '/menus');
      a.dialogAnswer = 'dismiss';
      await U.clickRow(a, 0, 'menuCd', 'SYS');
      const b0 = snapAll();
      await U.clickRow(a, 1, 'menuDtlCd', cd); await U.btn(a, 1, '행 삭제');
      const i = await U.rowIdx(a, 1, 'menuDtlCd', cd);
      const st = (await U.rows(a, 1))[i].cells._status;
      await U.btn(a, 1, '저장');
      const mDel = await U.alertText(a, 1);
      a.dialogAnswer = 'accept';
      await U.gotoGrid(a, '/menus');
      a.dialogAnswer = 'dismiss';
      await U.clickRow(a, 0, 'menuCd', 'SYS');
      const eUrl = await U.opensEditor(a, 1, i, 'menuUrl');
      const eUse = await U.opensEditor(a, 1, i, 'useYn');
      const eNm = await U.opensEditor(a, 1, i, 'menuDtlNm');
      let mEdit = '';
      if (eUrl) { await U.editText(a, 1, i, 'menuUrl', '/changed'); await U.btn(a, 1, '저장'); mEdit += await U.alertText(a, 1); }
      res[cd] = { st, mDel, eUrl, eUse, eNm, mEdit, ok: b0 === snapAll() && (st !== '삭제' || mDel.length > 0) && (!eUrl || mEdit.length > 0) && !eUse && eNm };
    }
    R.check('TC-11-06a', '그룹 관리·메뉴 관리 소메뉴: 삭제 막힘, 경로·사용여부 변경 막힘, 이름은 편집 가능, DB 변경 없음', res.GRP.ok && res.MENU.ok, res);
    a.dialogAnswer = 'accept';
    await U.gotoGrid(a, '/menus');
    a.dialogAnswer = 'dismiss';
    const b0 = snapAll();
    const i = await U.rowIdx(a, 0, 'menuCd', 'SYS');
    const eUse = await U.opensEditor(a, 0, i, 'useYn');
    let m = '';
    if (eUse) { await U.editSelect(a, 0, i, 'useYn', '미사용'); await U.btn(a, 0, '저장'); m = await U.alertText(a, 0); }
    const eNm = await U.opensEditor(a, 0, i, 'menuNm');
    R.check('TC-11-06b', '핵심 소메뉴가 속한 대메뉴(SYS) 미사용 막힘, 이름 편집 가능, DB 변경 없음', b0 === snapAll() && (!eUse || m.length > 0) && eNm, { eUse, m, eNm });
  });
  await run('TC-11-08', '메뉴 미저장 확인', async () => {
    a.dialogAnswer = 'accept';
    await U.gotoGrid(a, '/menus');
    a.dialogAnswer = 'dismiss';
    await U.clickRow(a, 0, 'menuCd', 'SYS');
    const i = await U.rowIdx(a, 1, 'menuDtlCd', 'USER');
    await U.editText(a, 1, i, 'menuDtlNm', '사용자관리변경');
    a.dialogs = [];
    await U.clickRow(a, 0, 'menuCd', 'BASE');
    const t = await U.title(a, 1);
    R.check('TC-11-08', '소메뉴 미저장 변경 + 다른 대메뉴 선택 → 확인 창, 취소 시 시스템 관리 유지', a.dialogs[0] === MSG_UNSAVED && t.includes('시스템 관리'), { d: a.dialogs, t });
  });
  await run('TC-12-03', '행 삭제 표시', async () => {
    a.dialogAnswer = 'accept';
    await U.gotoGrid(a, '/roles');
    a.dialogAnswer = 'dismiss';
    await api(admin, 'POST', '/api/roles/save', { created: [{ roleCd: 'DEL_R', roleNm: '삭제롤', roleLvl: 1, sortOrd: 9, useYn: true, rmk: '' }], updated: [], deleted: [] });
    await a.getByRole('button', { name: '조회' }).click(); await U.W(a, 800);
    await U.clickRow(a, 0, 'roleCd', 'DEL_R'); await U.btn(a, 0, '행 삭제');
    const r = (await U.rows(a, 0)).find((x) => x.cells.roleCd === 'DEL_R');
    const still = psql("SELECT count(*) FROM role_mst WHERE role_cd='DEL_R'");
    R.check('TC-12-03', '기존 행 [행 삭제] → 행이 남고 상태 "삭제" 표시, 저장 전에는 DB 그대로', r?.cells._status === '삭제' && still === '1', r?.cells);
    await U.btn(a, 0, '저장');
  });
  await run('TC-12-09', '이름 길이(화면)', async () => {
    a.dialogAnswer = 'accept';
    await U.gotoGrid(a, '/roles');
    a.dialogAnswer = 'dismiss';
    const i = await U.rowIdx(a, 0, 'roleCd', 'USER');
    const l1 = await U.typeLen(a, 0, i, 'roleNm', 'n'.repeat(101));
    await U.gotoGrid(a, '/groups');
    const j = await U.rowIdx(a, 0, 'grpCd', 'DEFAULT');
    const l2 = await U.typeLen(a, 0, j, 'grpNm', 'n'.repeat(101));
    await U.gotoGrid(a, '/menus');
    await U.clickRow(a, 0, 'menuCd', 'BASE');
    const l3 = await U.typeLen(a, 1, 0, 'menuUrl', '/' + 'p'.repeat(200));
    R.check('TC-12-09', '길이 제한: 롤명·그룹명 101자→100자, 메뉴 경로 201자→200자까지만 입력됨', l1.len === 100 && l2.len === 100 && l3.len === 200, { l1, l2, l3 });
  });

  await browser.close();
  R.save();
})().catch((e) => { console.error(e); R.save(); process.exit(1); });
