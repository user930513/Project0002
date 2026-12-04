// T-012 화면 테스트 3: TS-14 아이디 로그인, TS-15 계정 잠금, TS-16 설정값(코드값 칸), TS-17 변경 주기 안내, TS-18 정수·콤보 (Playwright)
// 기대값: 03_design/screen-design.md SCR-001·002·003·004·005·006, 6장 7·8항, tech-design.md 3·5장, D-032~D-036
const { psql, reset, api, login, signup, tryLogin, uid, Recorder } = require('./lib');
const U = require('./ui');
const R = new Recorder('ui3');
const B = U.BASE;
const FAIL_MSG = '아이디 또는 비밀번호가 올바르지 않습니다.';
const LOCK_MSG = '로그인 실패 횟수를 초과하여 계정이 잠겼습니다. 관리자에게 문의하세요.';
const SEARCH_MSG = '검색 조건 값이 목록에 없습니다. 다시 조회하세요.';
const HINT = '영문 소문자로 시작, 영문 소문자·숫자 4~20자';
const PW = 'password1';
const snapAll = () => ['user_mst', 'role_mst', 'user_grp', 'menu_mst', 'menu_dtl', 'menu_user_role', 'cd_mst', 'cd_dtl'].map((t) => psql(`SELECT * FROM ${t} ORDER BY 1,2`)).join('\n');
async function run(id, desc, fn) {
  try { await fn(); } catch (e) { R.check(id, desc, false, 'EXCEPTION ' + String(e.message).slice(0, 400)); }
}
const path = (p) => new URL(p.url()).pathname;
const banner = async (p) => { const n = p.locator('main [role=note]'); return (await n.count()) ? (await n.first().innerText()).trim() : ''; };
const bannerText = (n) => `비밀번호를 변경한 지 ${n}개월이 지났습니다. 비밀번호를 변경해 주세요. [비밀번호 변경]`;

(async () => {
  reset();
  const browser = await U.chromium.launch();
  const admin = await login('admin', 'admin1234');
  await signup('테스트일', 'testu1', PW, 'u1@test.com');
  await signup('잠금화면', 'uilock1', PW);
  await signup('세션화면', 'uisess1', PW);
  await api(admin, 'POST', '/api/groups/save', { created: [{ grpCd: 'OFF_GRP', grpNm: '미사용그룹', roleCd: 'USER', sortOrd: 5, useYn: false, rmk: '' }], updated: [], deleted: [] });
  await api(admin, 'POST', '/api/roles/save', { created: [{ roleCd: 'OFF_ROLE', roleNm: '미사용롤', roleLvl: 1, sortOrd: 5, useYn: false, rmk: '' }], updated: [], deleted: [] });

  // ================= TS-14 아이디 로그인·회원가입 (화면) =================
  const p = await U.newPage(browser);
  async function signupForm(loginId, name, email, pw = PW, pw2 = PW) {
    await p.goto(B + '/signup');
    await p.fill('#loginId', loginId); await p.fill('#name', name); await p.fill('#email', email); await p.fill('#password', pw); await p.fill('#passwordConfirm', pw2);
    await p.click('button[type=submit]'); await U.W(p, 1200);
  }
  await run('TC-14-10', '회원가입 화면 안내', async () => {
    await p.goto(B + '/signup'); await U.W(p, 600);
    const t = await p.locator('form').innerText();
    const yIn = (await p.locator('#loginId').boundingBox()).y;
    const hint = p.getByText(HINT, { exact: true });
    const yHint = (await hint.count()) ? (await hint.first().boundingBox()).y : -1;
    R.check('TC-14-10', `회원가입: 아이디 입력란 아래에 안내 "${HINT}", 입력 항목 아이디·이름·이메일(선택)·비밀번호·비밀번호 확인 (SCR-002)`, yHint > yIn && /아이디/.test(t) && /이름/.test(t) && /이메일\s*\(선택\)/.test(t) && /비밀번호 확인/.test(t), { yIn, yHint, t: t.replace(/\n/g, ' | ') });
  });
  await run('TC-14-11', '대문자 아이디', async () => {
    await signupForm('Abcde1', '대문자', '');
    const v = await p.inputValue('#loginId');
    R.check('TC-14-11', '회원가입 아이디 대문자(Abcde1) → 아이디 형식 오류, 소문자로 바꾸지 않음(입력값 그대로), 가입 안 됨 (SCR-002, D-034)', path(p) === '/signup' && (await p.locator('#loginId[aria-invalid=true]').count()) === 1 && v === 'Abcde1' && psql("SELECT count(*) FROM user_mst WHERE lower(login_id)='abcde1'") === '0', { v, t: (await p.locator('form').innerText()).replace(/\n/g, ' | ') });
  });
  await run('TC-14-12', '아이디 형식', async () => {
    const res = {};
    for (const v of ['abc', '1abcd', 'ab_cd', '가나다라']) {
      await signupForm(v, '형식', '');
      res[v] = path(p) === '/signup' && (await p.locator('#loginId[aria-invalid=true]').count()) === 1;
    }
    R.check('TC-14-12', '회원가입 아이디 3자·숫자로 시작·밑줄·한글 → 각각 아이디 오류, 가입 안 됨 (SCR-002)', Object.values(res).every(Boolean) && psql('SELECT count(*) FROM user_mst') === '4', res);
  });
  await run('TC-14-13', '이메일 없이 가입', async () => {
    await signupForm('uiid1', '이메일없음', '');
    R.check('TC-14-13', '이메일 비우고 가입 → 로그인 화면 이동, 가입됨(이메일 없음) (SCR-002 이메일 선택)', path(p) === '/login' && psql("SELECT coalesce(email,'(NULL)')||'/'||grp_cd FROM user_mst WHERE login_id='uiid1'") === '(NULL)/DEFAULT', path(p));
  });
  await run('TC-14-14', '이메일 중복(대소문자)', async () => {
    await signupForm('uiid2', '메일중복', 'U1@TEST.COM');
    const t = await p.locator('form').innerText();
    R.check('TC-14-14', '이메일 대소문자만 다른 중복(U1@TEST.COM) → 오류 표시, 가입 안 됨 (SCR-002, D-031)', path(p) === '/signup' && /이메일/.test(t) && psql("SELECT count(*) FROM user_mst WHERE login_id='uiid2'") === '0', t.replace(/\n/g, ' | '));
  });
  await run('TC-14-16', '아이디 앞뒤 공백', async () => {
    await signupForm('  uiid3  ', '공백', '');
    R.check('TC-14-16', '회원가입 아이디 앞뒤 공백("  uiid3  ") → 공백 제거해 uiid3로 가입 (SCR-002, D-034)', path(p) === '/login' && psql("SELECT count(*) FROM user_mst WHERE login_id='uiid3'") === '1', path(p));
  });
  await run('TC-14-15', '대문자·공백 로그인', async () => {
    await p.goto(B + '/login'); await p.fill('#loginId', '  UIID1  '); await p.fill('#password', PW); await p.click('button[type=submit]'); await U.W(p, 1500);
    const h = await p.locator('header').innerText().catch(() => '');
    R.check('TC-14-15', '로그인 아이디 "  UIID1  "(대문자·앞뒤 공백) → 로그인 성공, 첫 화면 /codes, 헤더 "이메일없음(기본 그룹)" (SCR-001)', path(p) === '/codes' && h.includes('이메일없음(기본 그룹)'), { path: path(p), h });
    await p.context().clearCookies();
  });

  // ================= TS-15 계정 잠금 (화면) =================
  await run('TC-15-20', '화면 잠금', async () => {
    const msgs = [];
    for (let k = 0; k < 5; k++) {
      await p.goto(B + '/login'); await p.fill('#loginId', 'uilock1'); await p.fill('#password', 'wrongpass'); await p.click('button[type=submit]'); await U.W(p, 1000);
      msgs.push((await p.locator('form [role=alert]').innerText().catch(() => '')).trim());
    }
    await p.goto(B + '/login'); await p.fill('#loginId', 'uilock1'); await p.fill('#password', PW); await p.click('button[type=submit]'); await U.W(p, 1200);
    const ok = (await p.locator('form [role=alert]').innerText().catch(() => '')).trim();
    R.check('TC-15-20', `로그인 화면 5회 실패 → 1~4회 "${FAIL_MSG}", 5회째 "${LOCK_MSG}", 이후 맞는 비밀번호도 잠금 문구·로그인 화면 유지 (SCR-001)`, msgs.slice(0, 4).every((m) => m === FAIL_MSG) && msgs[4] === LOCK_MSG && ok === LOCK_MSG && path(p) === '/login' && psql("SELECT login_fail_cnt||'|'||lock_yn FROM user_mst WHERE login_id='uilock1'") === '5|true', { msgs, ok });
  });
  const s = await U.newPage(browser);
  await run('TC-15-23', '로그인 유지 중 잠김(화면)', async () => {
    await U.uiLogin(s, 'uisess1', PW);
    const p0 = path(s);
    for (let k = 0; k < 5; k++) await tryLogin('uisess1', 'wrongpass');
    await s.getByRole('button', { name: '조회' }).click(); await U.W(s, 1500);
    const p1 = path(s);
    await s.goto(B + '/codes'); await U.W(s, 1500);
    R.check('TC-15-23', '로그인 유지 중(/codes) 다른 사람의 실패로 잠김 → 다음 요청([조회])에서 로그아웃되어 /login, 다시 /codes 주소 진입도 /login (기술 3장, 화면 설계 2장)', p0 === '/codes' && p1 === '/login' && path(s) === '/login', { p0, p1, p2: path(s) });
  });
  const a = await U.newPage(browser);
  await U.uiLogin(a, 'admin', 'admin1234');
  await run('TC-15-21', '잠금 해제(화면)', async () => {
    await U.gotoGrid(a, '/users');
    let rs = await U.rows(a, 0);
    const lk = rs.find((r) => r.cells.loginId === 'uilock1');
    const i = lk.idx; const j = rs.find((r) => r.cells.loginId === 'testu1').idx;
    const show = `${lk.cells.lockYn}/${lk.cells.loginFailCnt}`;
    const eOther = await U.opensEditor(a, 0, j, 'lockYn');
    const eLocked = await U.opensEditor(a, 0, i, 'lockYn');
    await U.cell(a, 0, i, 'lockYn').dblclick(); await U.W(a, 400);
    const opts = await U.selectOptions(a);
    await a.keyboard.press('Escape'); await U.W(a, 300);
    R.check('TC-15-21a', '사용자 관리: 잠긴 행은 잠금 "잠김"·실패횟수 5, 잠금 칸은 잠긴 행만 편집(콤보에 "정상"), 정상 행은 편집 불가 (SCR-004)', show === '잠김/5' && eLocked && !eOther && opts.includes('정상'), { show, eLocked, eOther, opts });
    const u0 = psql("SELECT upd_dt FROM user_mst WHERE login_id='uilock1'");
    await U.editSelect(a, 0, i, 'lockYn', '정상');
    const stt = (await U.rows(a, 0)).find((r) => r.idx === i).cells._status;
    await U.btn(a, 0, '저장'); await U.W(a, 800);
    const db = psql("SELECT login_fail_cnt||'|'||lock_yn FROM user_mst WHERE login_id='uilock1'");
    rs = await U.rows(a, 0);
    const after = rs.find((r) => r.cells.loginId === 'uilock1').cells;
    const lg = await tryLogin('uilock1', PW);
    R.check('TC-15-21b', '잠긴 행 잠금 → "정상" 선택(상태 "수정") → 저장 → DB 잠금 해제·실패 0·수정일시 갱신, grid "정상"/0, 이후 로그인 성공 (SCR-004, R-028)', stt === '수정' && db === '0|false' && psql("SELECT upd_dt FROM user_mst WHERE login_id='uilock1'") !== u0 && after.lockYn === '정상' && after.loginFailCnt === '0' && lg.status === 200, { stt, db, after, lg: lg.status, msg: await U.alertText(a, 0) });
  });
  await run('TC-15-22', '잠금 검색 조건', async () => {
    a.dialogAnswer = 'accept'; await U.gotoGrid(a, '/users'); a.dialogAnswer = 'dismiss';
    const opts = await a.locator('#lockFilter option').allInnerTexts();
    const q = async (v) => { await a.selectOption('#lockFilter', { label: v }); await a.getByRole('button', { name: '조회' }).click(); await U.W(a, 1000); return (await U.rows(a, 0)).map((r) => r.cells.loginId).sort().join(); };
    const lk = await q('잠김'); const nm = await q('정상'); const al = await q('전체');
    R.check('TC-15-22', '사용자 관리 잠금 검색 콤보(전체/잠김/정상): 잠김 → 잠긴 사용자(uisess1)만, 정상 → 나머지, 전체 → 모두 (SCR-004, R-031)', opts.join() === '전체,잠김,정상' && lk === psql("SELECT string_agg(login_id, ',' ORDER BY login_id) FROM user_mst WHERE lock_yn") && lk === 'uisess1' && nm === psql("SELECT string_agg(login_id, ',' ORDER BY login_id) FROM user_mst WHERE NOT lock_yn") && al === psql("SELECT string_agg(login_id, ',' ORDER BY login_id) FROM user_mst"), { opts, lk, nm, al });
  });

  await run('TC-15-24', '잠긴 행 이름만 수정', async () => {
    a.dialogAnswer = 'accept'; await U.gotoGrid(a, '/users'); a.dialogAnswer = 'dismiss';
    const i = await U.rowIdx(a, 0, 'loginId', 'uisess1');
    await U.editText(a, 0, i, 'userNm', '세션화면수정');
    await U.btn(a, 0, '저장'); await U.W(a, 800);
    const db = psql("SELECT user_nm||'|'||login_fail_cnt||'|'||lock_yn FROM user_mst WHERE login_id='uisess1'");
    const row = (await U.rows(a, 0)).find((r) => r.cells.loginId === 'uisess1').cells;
    R.check('TC-15-24', '잠긴 사용자 행에서 이름만 고쳐 저장 → 이름만 바뀌고 잠금·실패 횟수 그대로(grid "잠김") (D-036)', db === '세션화면수정|5|true' && row.lockYn === '잠김', { db, row, msg: await U.alertText(a, 0) });
  });

  // ================= TS-16 설정값: 코드 관리 코드값 칸 (화면) =================
  await run('TC-16-11', '코드값 칸', async () => {
    a.dialogAnswer = 'accept'; await U.gotoGrid(a, '/codes'); a.dialogAnswer = 'dismiss';
    await U.clickRow(a, 0, 'cd', 'SYS_CONFIG');
    let rs = await U.rows(a, 1);
    const vals = rs.map((r) => `${r.cells.dtlCd}=${r.cells.cdVal}`).sort().join();
    R.check('TC-16-11a', '코드 관리 SYS_CONFIG 선택 → 상세 LOGIN_FAIL_LIMIT 코드값 5, PWD_CHG_CYCLE 코드값 12 표시 (D-032)', vals === 'LOGIN_FAIL_LIMIT=5,PWD_CHG_CYCLE=12', vals);
    const i = await U.rowIdx(a, 1, 'dtlCd', 'LOGIN_FAIL_LIMIT');
    const len = await U.typeLen(a, 1, i, 'cdVal', 'v'.repeat(101));
    R.check('TC-16-11b', '코드값에 101자 입력 → 100자까지만 입력됨 (SCR-005 최대 100자)', len.len === 100, len);
    await U.editText(a, 1, i, 'cdVal', '3');
    await U.btn(a, 1, '저장'); await U.W(a, 600);
    const db = psql("SELECT cd_val FROM cd_dtl WHERE cd='SYS_CONFIG' AND dtl_cd='LOGIN_FAIL_LIMIT'");
    await signup('설정화면', 'cfgui1', PW);
    const rr = []; for (let k = 0; k < 3; k++) rr.push((await tryLogin('cfgui1', 'wrongpass')).json.message);
    R.check('TC-16-11c', '코드 관리 화면에서 LOGIN_FAIL_LIMIT 코드값 3으로 저장 → DB 반영, 다음 로그인부터 3회째 실패에서 잠금 (R-028, D-032)', db === '3' && rr[1] === FAIL_MSG && rr[2] === LOCK_MSG, { db, rr, msg: await U.alertText(a, 1) });
    await U.editText(a, 1, i, 'cdVal', '');
    await U.btn(a, 1, '저장'); await U.W(a, 600);
    const nul = psql("SELECT coalesce(cd_val,'(NULL)') FROM cd_dtl WHERE cd='SYS_CONFIG' AND dtl_cd='LOGIN_FAIL_LIMIT'");
    R.check('TC-16-11d', '코드값을 지우고 저장 → DB NULL (D-036)', nul === '(NULL)', { nul, msg: await U.alertText(a, 1) });
    await U.editText(a, 1, i, 'cdVal', '5');
    await U.btn(a, 1, '저장'); await U.W(a, 600);
    R.check('TC-16-11e', '코드값 5로 되돌려 저장 → DB 5', psql("SELECT cd_val FROM cd_dtl WHERE cd='SYS_CONFIG' AND dtl_cd='LOGIN_FAIL_LIMIT'") === '5');
  });

  // ================= TS-17 변경 주기 안내 (화면) =================
  await signup('주기화면', 'cycui1', PW);
  psql("UPDATE user_mst SET pwd_chg_dt = now() - interval '13 months' WHERE login_id='cycui1'");
  const c = await U.newPage(browser);
  await run('TC-17-10', '변경 주기 안내', async () => {
    await U.uiLogin(c, 'cycui1', PW);
    const b1 = await banner(c); const p1 = path(c);
    await c.goto(B + '/account/password'); await U.W(c, 1200);
    const b2 = await banner(c);
    R.check('TC-17-10', `변경 주기(12개월) 지난 사용자 로그인 → 로그인 됨(/codes), 본문 위 "${bannerText(12)}"가 코드 관리·비밀번호 변경 화면 모두에 표시 (SCR-001 R-029)`, p1 === '/codes' && b1 === bannerText(12) && b2 === bannerText(12), { p1, b1, b2 });
    await c.goto(B + '/codes'); await U.W(c, 1200);
    await c.locator('main [role=note] a').click(); await U.W(c, 1200);
    R.check('TC-17-11', '안내의 [비밀번호 변경] → /account/password', path(c) === '/account/password', path(c));
    await c.fill('#currentPassword', PW); await c.fill('#newPassword', 'newpass123'); await c.fill('#newPasswordConfirm', 'newpass123');
    await c.click('main button[type=submit]'); await U.W(c, 1500);
    const b3 = await banner(c);
    await c.goto(B + '/codes'); await U.W(c, 1200);
    const b4 = await banner(c);
    R.check('TC-17-12', '비밀번호 변경 → 같은 화면에서 안내 사라짐, 다른 화면(/codes)에도 없음, pwd_chg_dt 갱신 (SCR-003, R-029)', b3 === '' && b4 === '' && psql("SELECT (abs(extract(epoch from now()-pwd_chg_dt))<30)::text FROM user_mst WHERE login_id='cycui1'") === 'true', { b3, b4 });
  });
  await run('TC-17-13', '주기 값 반영', async () => {
    await api(admin, 'POST', '/api/codes/SYS_CONFIG/details/save', { created: [], updated: [{ dtlCd: 'PWD_CHG_CYCLE', dtlCdNm: '비밀번호 변경 주기(개월)', cdVal: '3', sortOrd: Number(psql("SELECT sort_ord FROM cd_dtl WHERE dtl_cd='PWD_CHG_CYCLE'")), useYn: true, rmk: psql("SELECT coalesce(rmk,'') FROM cd_dtl WHERE dtl_cd='PWD_CHG_CYCLE'") }], deleted: [] });
    psql("UPDATE user_mst SET pwd_chg_dt = now() - interval '4 months' WHERE login_id='cycui1'");
    await c.goto(B + '/codes'); await U.W(c, 1500);
    const b = await banner(c);
    await a.goto(B + '/users'); await U.W(a, 1200);
    const ba = await banner(a);
    R.check('TC-17-13', `PWD_CHG_CYCLE=3, 마지막 변경 4개월 전 → "${bannerText(3)}"(개월 수는 설정값), 변경한 지 얼마 안 된 관리자는 안내 없음 (SCR-001 R-029)`, b === bannerText(3) && ba === '', { b, ba });
    await api(admin, 'POST', '/api/codes/SYS_CONFIG/details/save', { created: [], updated: [{ dtlCd: 'PWD_CHG_CYCLE', dtlCdNm: '비밀번호 변경 주기(개월)', cdVal: '12', sortOrd: Number(psql("SELECT sort_ord FROM cd_dtl WHERE dtl_cd='PWD_CHG_CYCLE'")), useYn: true, rmk: psql("SELECT coalesce(rmk,'') FROM cd_dtl WHERE dtl_cd='PWD_CHG_CYCLE'") }], deleted: [] });
  });

  await run('TC-17-14', '쓸 수 있는 화면 없는 사용자 안내', async () => {
    await api(admin, 'POST', '/api/groups/save', { created: [{ grpCd: 'NONE_GRP', grpNm: '권한 없는 그룹', roleCd: 'USER', sortOrd: 4, useYn: true, rmk: '' }], updated: [], deleted: [] });
    await signup('권한없음', 'noneuser', PW);
    await api(admin, 'POST', '/api/users/save', { updated: [{ userId: uid('noneuser'), userNm: '권한없음', grpCd: 'NONE_GRP' }], deleted: [] });
    psql("UPDATE user_mst SET pwd_chg_dt = now() - interval '13 months' WHERE login_id='noneuser'");
    const n = await U.newPage(browser);
    await U.uiLogin(n, 'noneuser', PW);
    const b = await banner(n); const t = await n.locator('main').innerText();
    R.check('TC-17-14', '쓸 수 있는 화면이 없는 사용자도 변경 주기가 지나면 안내 표시("사용할 수 있는 화면이 없습니다" 화면) (SCR-001 R-029 모든 화면)', b === bannerText(12) && t.includes('사용할 수 있는 화면이 없습니다. 관리자에게 문의하세요.'), { b, t });
    await n.context().close();
  });

  // ================= TS-18 정수·콤보 (화면) =================
  await run('TC-18-01', '정수 칸 키 입력', async () => {
    a.dialogAnswer = 'accept'; await U.gotoGrid(a, '/codes'); a.dialogAnswer = 'dismiss';
    await U.btn(a, 0, '행 추가');
    const v = await U.typeKeys(a, 0, 0, 'sortOrd', '1a.2-3e+ 4,5');
    R.check('TC-18-01', '정렬순서에 "1a.2-3e+ 4,5" 키 입력 → 숫자만 들어감(12345): 문자·소수점·부호·공백·쉼표 막힘 (R-030, 화면 설계 6장 7항)', v === '12345', v);
    const res = {};
    for (const t of ['1.5', 'abc', '-7', '3e2']) res[t] = await U.pasteInto(a, 0, 0, 'sortOrd', '', t);
    const ctl = await U.pasteInto(a, 0, 0, 'sortOrd', '1', '42');
    R.check('TC-18-02', '정렬순서에 붙여넣기 "1.5"·"abc"·"-7"·"3e2" → 숫자 외 문자는 들어가지 않음 (R-030). 대조: "1" 뒤에 "42" 붙여넣기 → "142"(붙여넣기 동작 확인)', ctl.v === '142' && Object.values(res).every((x) => /^\d*$/.test(x.v)), { res, ctl });
    await U.btn(a, 0, '행 삭제');
  });
  await run('TC-18-03', '정렬순서 자릿수', async () => {
    a.dialogAnswer = 'accept'; await U.gotoGrid(a, '/codes'); a.dialogAnswer = 'dismiss';
    const b0 = snapAll();
    await U.btn(a, 0, '행 추가');
    await U.editText(a, 0, 0, 'cd', 'UI_SO'); await U.editText(a, 0, 0, 'cdNm', '자릿수');
    const v10 = await U.typeKeys(a, 0, 0, 'sortOrd', '1234567890', true);
    const shown = (await U.rows(a, 0))[0].cells.sortOrd;
    await U.btn(a, 0, '저장'); await U.W(a, 600);
    const m = await U.alertText(a, 0);
    const saved = psql("SELECT coalesce(sort_ord::text,'') FROM cd_mst WHERE cd='UI_SO'");
    R.check('TC-18-03', '정렬순서 10자리(1234567890) → 9자리까지만 입력되거나 저장 시 오류, 10자리 값은 저장 안 됨 (화면 설계 6장 7항 최대 9자리)', saved !== '1234567890' && (v10.length <= 9 ? true : (m.includes('1행') && b0 === snapAll())), { v10, shown, m, saved });
    if (saved) await api(admin, 'POST', '/api/codes/save', { created: [], updated: [], deleted: [{ cd: 'UI_SO' }] });
    a.dialogAnswer = 'accept'; await U.gotoGrid(a, '/codes'); a.dialogAnswer = 'dismiss';
    await U.btn(a, 0, '행 추가');
    await U.editText(a, 0, 0, 'cd', 'UI_SO9'); await U.editText(a, 0, 0, 'cdNm', '9자리');
    await U.typeKeys(a, 0, 0, 'sortOrd', '999999999', true);
    await U.btn(a, 0, '저장'); await U.W(a, 600);
    R.check('TC-18-03b', '정렬순서 9자리(999999999) → 저장됨(경계)', psql("SELECT sort_ord FROM cd_mst WHERE cd='UI_SO9'") === '999999999', await U.alertText(a, 0));
    await api(admin, 'POST', '/api/codes/save', { created: [], updated: [], deleted: [{ cd: 'UI_SO9' }] });
  });
  await run('TC-18-04', '모든 grid 정수 칸', async () => {
    const res = {};
    // 롤 레벨은 본인 롤(ADMIN) 행이 편집 불가(SCR-007)이므로 USER 행에서 확인
    for (const [scr, i, col, pre, rk] of [['/groups', 0, 'sortOrd', null], ['/roles', 0, 'sortOrd', null], ['/roles', 0, 'roleLvl', null, ['roleCd', 'USER']], ['/menus', 0, 'sortOrd', null], ['/menus', 1, 'sortOrd', ['menuCd', 'SYS']], ['/codes', 1, 'sortOrd', ['cd', 'REGION']]]) {
      a.dialogAnswer = 'accept'; await U.gotoGrid(a, scr); a.dialogAnswer = 'dismiss';
      if (pre) await U.clickRow(a, 0, pre[0], pre[1]);
      const idx = rk ? await U.rowIdx(a, i, rk[0], rk[1]) : 0;
      const key = await U.typeKeys(a, i, idx, col, 'x.-5');
      const pst = await U.pasteInto(a, i, idx, col, '', '-2.5');
      const ctl = await U.pasteInto(a, i, idx, col, '', '7');
      res[`${scr}#${i}.${col}`] = { key, pst: pst.v, ctl: ctl.v, how: pst.how };
    }
    R.check('TC-18-04', '그룹·롤(정렬순서·레벨)·대메뉴·소메뉴·상세코드의 정수 칸에 "x.-5" 키 입력 → "5", "-2.5" 붙여넣기 → 숫자 외 문자 없음, 대조 "7" 붙여넣기 → "7" (R-030)', Object.values(res).every((x) => x.key === '5' && /^\d*$/.test(x.pst) && x.ctl === '7'), res);
  });
  await run('TC-18-05', '레벨 붙여넣기', async () => {
    a.dialogAnswer = 'accept'; await U.gotoGrid(a, '/roles'); a.dialogAnswer = 'dismiss';
    const b0 = snapAll();
    await U.btn(a, 0, '행 추가');
    await U.editText(a, 0, 0, 'roleCd', 'UI_LV'); await U.editText(a, 0, 0, 'roleNm', '레벨');
    const pst = await U.pasteInto(a, 0, 0, 'roleLvl', '', '9.9');
    const ctl = await U.pasteInto(a, 0, 0, 'roleLvl', '', '3');
    const v = await U.typeKeys(a, 0, 0, 'roleLvl', '0', true);
    await U.btn(a, 0, '저장');
    const m0 = await U.alertText(a, 0);
    await U.typeKeys(a, 0, 0, 'roleLvl', '10', true);
    await U.btn(a, 0, '저장');
    const m10 = await U.alertText(a, 0);
    R.check('TC-18-05', '롤 레벨에 "9.9" 붙여넣기 → 숫자 외 없음(대조 "3" → "3"), 레벨 0·10 → 저장 시 오류 행 알림, DB 변경 없음 (R-030, 6장 7항 범위 밖이면 저장 시 오류)', /^\d*$/.test(pst.v) && ctl.v === '3' && v === '0' && m0.includes('1행') && m10.includes('1행') && b0 === snapAll(), { pst, ctl, m0, m10 });
    await U.btn(a, 0, '행 삭제');
  });
  await run('TC-18-06', '사용여부 콤보', async () => {
    a.dialogAnswer = 'accept'; await U.gotoGrid(a, '/codes'); a.dialogAnswer = 'dismiss';
    const i = await U.rowIdx(a, 0, 'cd', 'REGION');
    await U.cell(a, 0, i, 'useYn').dblclick(); await U.W(a, 400);
    const opts = await U.selectOptions(a);
    await a.keyboard.type('abc'); await a.keyboard.press('Enter'); await U.W(a, 500);
    const after = (await U.rows(a, 0)).find((r) => r.idx === i).cells.useYn;
    await a.keyboard.press('Escape');
    R.check('TC-18-06', '사용여부 칸은 콤보(사용/미사용)이고 글자를 쳐도 목록 밖 값이 들어가지 않음 (R-031, 6장 8항)', opts.join() === '사용,미사용' && ['사용', '미사용'].includes(after), { opts, after });
  });
  await run('TC-18-07', '검색 콤보', async () => {
    a.dialogAnswer = 'accept'; await U.gotoGrid(a, '/users'); a.dialogAnswer = 'dismiss';
    const tags = await a.evaluate(() => ['grpFilter', 'lockFilter'].map((x) => document.getElementById(x)?.tagName));
    const gopts = await a.locator('#grpFilter option').allInnerTexts();
    await U.gotoGrid(a, '/groups');
    const rtag = await a.evaluate(() => document.getElementById('roleFilter')?.tagName);
    const ropts = await a.locator('#roleFilter option').allInnerTexts();
    await a.selectOption('#roleFilter', { label: '일반' }); await a.getByRole('button', { name: '조회' }).click(); await U.W(a, 1000);
    const g1 = (await U.rows(a, 0)).map((r) => r.cells.grpCd).sort().join();
    R.check('TC-18-07', '검색 조건 콤보: 사용자 관리 그룹(미사용 그룹 포함)·잠금, 그룹 관리 롤(전체 + 미사용 롤 포함 전체 롤) 모두 select, 롤 "일반" 검색 → USER 롤 그룹만 (SCR-004·006, R-031)', tags.join() === 'SELECT,SELECT' && rtag === 'SELECT' && gopts.includes('미사용그룹') && ropts.join() === '전체,관리자,일반,미사용롤' && g1 === psql("SELECT string_agg(grp_cd, ',' ORDER BY grp_cd) FROM user_grp WHERE role_cd='USER'"), { tags, rtag, gopts, ropts, g1 });
  });
  await run('TC-18-08', '목록에서 사라진 검색 값', async () => {
    await api(admin, 'POST', '/api/groups/save', { created: [{ grpCd: 'GONE_GRP', grpNm: '지울그룹', roleCd: 'USER', sortOrd: 7, useYn: true, rmk: '' }], updated: [], deleted: [] });
    await api(admin, 'POST', '/api/roles/save', { created: [{ roleCd: 'GONE_ROLE', roleNm: '지울롤', roleLvl: 1, sortOrd: 7, useYn: true, rmk: '' }], updated: [], deleted: [] });
    a.dialogAnswer = 'accept'; await U.gotoGrid(a, '/users'); a.dialogAnswer = 'dismiss';
    await a.selectOption('#grpFilter', 'GONE_GRP');
    await api(admin, 'POST', '/api/groups/save', { created: [], updated: [], deleted: [{ grpCd: 'GONE_GRP' }] });
    await a.getByRole('button', { name: '조회' }).click(); await U.W(a, 1200);
    const m1 = await a.locator('main').innerText();
    await U.gotoGrid(a, '/groups');
    await a.selectOption('#roleFilter', 'GONE_ROLE');
    await api(admin, 'POST', '/api/roles/save', { created: [], updated: [], deleted: [{ roleCd: 'GONE_ROLE' }] });
    await a.getByRole('button', { name: '조회' }).click(); await U.W(a, 1200);
    const m2 = await a.locator('main').innerText();
    R.check('TC-18-08', `화면을 연 뒤 지워진 그룹·롤로 검색 → "${SEARCH_MSG}" 표시 (R-031, D-036)`, m1.includes(SEARCH_MSG) && m2.includes(SEARCH_MSG), { m1: m1.slice(0, 200), m2: m2.slice(0, 200) });
  });

  await browser.close();
  R.save();
})().catch((e) => { console.error(e); R.save(); process.exit(1); });
