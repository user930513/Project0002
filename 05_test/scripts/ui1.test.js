// T-008 화면 테스트 1: TS-01 ~ TS-06 (Playwright)
const { psql, reset, api, login, signup, Recorder } = require('./lib');
const U = require('./ui');
const R = new Recorder('ui1');
const B = U.BASE;
const MSG_UNSAVED = '저장하지 않은 변경 사항이 있습니다. 이동할까요?';
const uid = (email) => Number(psql(`SELECT user_id FROM user_mst WHERE email='${email}'`));
async function run(id, desc, fn) {
  try { await fn(); } catch (e) { R.check(id, desc, false, 'EXCEPTION ' + String(e.message).slice(0, 400)); }
}
const path = (p) => new URL(p.url()).pathname;

(async () => {
  reset();
  const browser = await U.chromium.launch();
  const admin = await login('admin@example.com', 'admin1234');

  // ================= TS-01 =================
  const p = await U.newPage(browser);
  await run('TC-01-01', '회원가입 빈 값 제출 → 4개 항목 필수 오류, DB 변경 없음', async () => {
    const c0 = psql('SELECT count(*) FROM user_mst');
    await p.goto(B + '/signup'); await p.click('button[type=submit]'); await U.W(p);
    const inv = await p.locator('input[aria-invalid=true]').count();
    const txt = await p.locator('form').innerText();
    R.check('TC-01-01', '회원가입 빈 값 제출 → 4개 항목 필수 오류, DB 변경 없음', inv === 4 && path(p) === '/signup' && psql('SELECT count(*) FROM user_mst') === c0, `invalid=${inv} ${txt.replace(/\n/g, ' | ')}`);
  });
  async function signupForm(name, email, pw, pw2) {
    await p.goto(B + '/signup');
    await p.fill('#name', name); await p.fill('#email', email); await p.fill('#password', pw); await p.fill('#passwordConfirm', pw2);
    await p.click('button[type=submit]'); await U.W(p, 1000);
  }
  await run('TC-01-02', '회원가입 이메일 형식 오류 → 이메일 오류', async () => {
    await signupForm('가', 'not-an-email', 'password1', 'password1');
    R.check('TC-01-02', '회원가입 이메일 형식 오류 → 이메일 항목 오류, 가입 안 됨', await p.locator('#email[aria-invalid=true]').count() === 1 && path(p) === '/signup' && psql("SELECT count(*) FROM user_mst WHERE email='not-an-email'") === '0', await p.locator('form').innerText());
  });
  await run('TC-01-03', '회원가입 비밀번호 7자 → 오류', async () => {
    await signupForm('가', 'seven@test.com', 'pass123', 'pass123');
    R.check('TC-01-03', '회원가입 비밀번호 7자 → 비밀번호 오류, 가입 안 됨', await p.locator('#password[aria-invalid=true]').count() === 1 && psql("SELECT count(*) FROM user_mst WHERE email='seven@test.com'") === '0', await p.locator('form').innerText());
  });
  await run('TC-01-04', '회원가입 비밀번호 확인 불일치 → 오류', async () => {
    await signupForm('가', 'mis@test.com', 'password1', 'password2');
    R.check('TC-01-04', '회원가입 비밀번호 확인 불일치 → 확인 항목 오류, 가입 안 됨', await p.locator('#passwordConfirm[aria-invalid=true]').count() === 1 && psql("SELECT count(*) FROM user_mst WHERE email='mis@test.com'") === '0', await p.locator('form').innerText());
  });
  await run('TC-01-05', '회원가입 정상', async () => {
    await signupForm('테스트일', 'u1@test.com', 'password1', 'password1');
    await U.W(p, 800);
    R.check('TC-01-05', '회원가입 정상(8자 비밀번호) → 로그인 화면 이동, user_mst 생성', path(p) === '/login' && psql("SELECT user_nm||'/'||grp_cd FROM user_mst WHERE email='u1@test.com'") === '테스트일/DEFAULT', path(p));
  });
  await run('TC-01-06', '회원가입 이메일 중복', async () => {
    const c0 = psql('SELECT count(*) FROM user_mst');
    await signupForm('중복', 'u1@test.com', 'password1', 'password1');
    const t = await p.locator('form').innerText();
    R.check('TC-01-06', '회원가입 이메일 중복 → 오류 표시, 화면 유지, DB 변경 없음', path(p) === '/signup' && psql('SELECT count(*) FROM user_mst') === c0 && /이메일/.test(t) && (await p.locator('[aria-invalid=true], [role=alert]').count()) > 0, t.replace(/\n/g, ' | '));
  });
  await run('TC-01-19', '링크', async () => {
    await p.goto(B + '/signup'); await p.getByRole('link', { name: '로그인으로 돌아가기' }).click(); await U.W(p, 800);
    const a = path(p);
    await p.getByRole('link', { name: '회원가입' }).click(); await U.W(p, 800);
    R.check('TC-01-19', '회원가입 화면 "로그인으로 돌아가기" → /login, 로그인 화면 "회원가입" → /signup', a === '/login' && path(p) === '/signup', `${a} ${path(p)}`);
  });
  await run('TC-01-08', '로그인 검증', async () => {
    await p.goto(B + '/login'); await p.click('button[type=submit]'); await U.W(p);
    const n = await p.locator('input[aria-invalid=true]').count();
    await p.fill('#email', 'bad'); await p.fill('#password', 'x'); await p.click('button[type=submit]'); await U.W(p);
    const e = await p.locator('#email[aria-invalid=true]').count();
    R.check('TC-01-08', '로그인 빈 값 → 2개 필수 오류, 이메일 형식 오류 → 이메일 오류, 화면 유지', n === 2 && e === 1 && path(p) === '/login', `${n} ${e} ${await p.locator('form').innerText()}`);
  });
  const MSG = '이메일 또는 비밀번호가 올바르지 않습니다.';
  await run('TC-01-09', '로그인 비밀번호 틀림', async () => {
    await p.goto(B + '/login'); await p.fill('#email', 'admin@example.com'); await p.fill('#password', 'wrongpass'); await p.click('button[type=submit]'); await U.W(p, 1000);
    R.check('TC-01-09', `로그인 비밀번호 틀림 → "${MSG}", 화면 유지`, (await p.locator('form').innerText()).includes(MSG) && path(p) === '/login', await p.locator('form').innerText());
  });
  await run('TC-01-10', '로그인 없는 이메일', async () => {
    await p.goto(B + '/login'); await p.fill('#email', 'nobody@test.com'); await p.fill('#password', 'whatever1'); await p.click('button[type=submit]'); await U.W(p, 1000);
    R.check('TC-01-10', `로그인 없는 이메일 → 같은 문구 "${MSG}"`, (await p.locator('form').innerText()).includes(MSG) && path(p) === '/login', await p.locator('form').innerText());
  });
  await run('TC-01-13', '미로그인 화면 이동', async () => {
    const q = await U.newPage(browser);
    const bad = [];
    for (const u of ['/', '/users', '/codes', '/groups', '/roles', '/menus', '/account/password']) {
      await q.goto(B + u); await U.W(q, 500);
      if (path(q) !== '/login') bad.push(u + '→' + path(q));
    }
    R.check('TC-01-13', '미로그인 상태 화면 7개(/, 화면 6개, 비밀번호 변경) → /login', bad.length === 0, bad);
    await q.context().close();
  });
  await run('TC-01-12', '로그아웃', async () => {
    await U.uiLogin(p, 'admin@example.com', 'admin1234');
    await p.getByRole('button', { name: '로그아웃' }).click(); await U.W(p, 1000);
    const a = path(p);
    await p.goto(B + '/codes'); await U.W(p, 500);
    const r = await p.evaluate(async () => (await fetch('/api/codes')).status);
    R.check('TC-01-12', '로그아웃 → /login, 이후 /codes 접근 → /login, API 401', a === '/login' && path(p) === '/login' && r === 401, `${a} ${path(p)} api=${r}`);
  });
  await run('TC-01-16', '비밀번호 변경 검증', async () => {
    await U.uiLogin(p, 'u1@test.com', 'password1');
    const h0 = psql("SELECT pwd_hash FROM user_mst WHERE email='u1@test.com'");
    await p.goto(B + '/account/password'); await U.W(p, 800);
    const pg = await p.locator('main').innerText();
    R.check('TC-01-18', '비밀번호 변경 화면에 목업 비밀번호 안내가 없음 (SCR-003)', !pg.includes('목업'), pg.replace(/\n/g, ' | '));
    const sub = async (a, b, c) => { await p.fill('#currentPassword', a); await p.fill('#newPassword', b); await p.fill('#newPasswordConfirm', c); await p.click('main button[type=submit]'); await U.W(p, 1000); return p.locator('main').innerText(); };
    let t = await sub('', '', '');
    const n0 = await p.locator('main input[aria-invalid=true]').count();
    t = await sub('password1', 'short7a', 'short7a');
    const n1 = await p.locator('#newPassword[aria-invalid=true]').count();
    t = await sub('password1', 'newpass123', 'newpass124');
    const n2 = await p.locator('#newPasswordConfirm[aria-invalid=true]').count();
    const t3 = await sub('wrongpass1', 'newpass123', 'newpass123');
    const n3 = await p.locator('#currentPassword[aria-invalid=true], main [role=alert]').count();
    R.check('TC-01-16', '비밀번호 변경: 빈 값(3개 오류)·새 비밀번호 7자·확인 불일치·현재 비밀번호 틀림 → 각각 오류, 해시 그대로', n0 === 3 && n1 === 1 && n2 === 1 && n3 >= 1 && psql("SELECT pwd_hash FROM user_mst WHERE email='u1@test.com'") === h0, `${n0} ${n1} ${n2} ${n3} :: ${t3.replace(/\n/g, ' | ')}`);
    const t4 = await sub('password1', 'newpass123', 'newpass123');
    const changed = psql("SELECT pwd_hash FROM user_mst WHERE email='u1@test.com'") !== h0;
    const okNew = (await api(null, 'POST', '/api/auth/login', { email: 'u1@test.com', password: 'newpass123' })).status;
    const okOld = (await api(null, 'POST', '/api/auth/login', { email: 'u1@test.com', password: 'password1' })).status;
    R.check('TC-01-17', '비밀번호 변경 정상 → 해시 변경, 새 비밀번호 로그인 성공·옛 비밀번호 실패', changed && okNew === 200 && okOld !== 200, `${t4.replace(/\n/g, ' | ')} new=${okNew} old=${okOld}`);
  });

  // ================= TS-02 =================
  await run('TC-02-02', '가입 사용자 첫 화면', async () => {
    await p.context().clearCookies();
    await U.uiLogin(p, 'u1@test.com', 'newpass123');
    await U.W(p, 800);
    R.check('TC-02-02', '가입 사용자(DEFAULT) 로그인 → 첫 화면 /codes', path(p) === '/codes', path(p));
    const m = await U.menuText(p);
    R.check('TC-02-03', '가입 사용자 좌측 메뉴 = 기준정보 > 코드 관리만', m.length === 1 && m[0].group === '기준정보' && JSON.stringify(m[0].items) === '["코드 관리*"]', m);
    const h = await p.locator('header').innerText();
    R.check('TC-02-04', '헤더 이름(그룹명) = "테스트일(기본 그룹)"', h.includes('테스트일(기본 그룹)'), h);
    await p.goto(B + '/users'); await U.W(p, 1000);
    R.check('TC-02-05', '가입 사용자가 /users 주소 진입 → 첫 허용 화면 /codes', path(p) === '/codes', path(p));
  });

  // ================= TS-03 =================
  const a = await U.newPage(browser);
  await U.uiLogin(a, 'admin@example.com', 'admin1234');
  await run('TC-03-01', '관리자 메뉴', async () => {
    R.check('TC-03-00', '관리자 로그인 → 첫 허용 화면 /users (SYS 정렬1, USER 정렬1)', path(a) === '/users', path(a));
    const m = await U.menuText(a);
    R.check('TC-03-01', '관리자 메뉴: 시스템 관리(사용자·그룹·롤·메뉴 관리), 기준정보(코드 관리) 정렬순', JSON.stringify(m.map((g) => [g.group, g.items.map((x) => x.replace('*', ''))])) === JSON.stringify([['시스템 관리', ['사용자 관리', '그룹 관리', '롤 관리', '메뉴 관리']], ['기준정보', []]]), m);
    R.check('TC-03-04a', '/users: 시스템 관리 펼침·기준정보 접힘, 사용자 관리 강조(aria-current)', m[0].expanded === 'true' && m[1].expanded === 'false' && m[0].items[0] === '사용자 관리*' && m[0].items.filter((x) => x.endsWith('*')).length === 1, m);
  });
  await run('TC-03-03', '펼침·접음', async () => {
    const g = a.locator('nav[aria-label="메뉴"] > ul > li > button');
    await g.nth(1).click(); await U.W(a);
    let m = await U.menuText(a);
    const opened = m[1].expanded === 'true' && m[1].items.join() === '코드 관리';
    await g.nth(1).click(); await U.W(a);
    m = await U.menuText(a);
    const closed = m[1].expanded === 'false' && m[1].items.length === 0;
    await g.nth(0).click(); await U.W(a);
    m = await U.menuText(a);
    const sysClosed = m[0].expanded === 'false' && m[0].items.length === 0;
    await g.nth(0).click(); await U.W(a);
    m = await U.menuText(a);
    R.check('TC-03-03', '대메뉴 클릭 → 펼침, 다시 클릭 → 접힘 (기준정보·시스템 관리)', opened && closed && sysClosed && m[0].expanded === 'true', m);
  });
  await run('TC-03-04', '현재 화면 강조', async () => {
    await a.goto(B + '/codes'); await U.W(a, 1000);
    const m = await U.menuText(a);
    R.check('TC-03-04b', '/codes: 기준정보 처음부터 펼침, 코드 관리 강조', m[1].expanded === 'true' && m[1].items[0] === '코드 관리*', m);
  });
  await run('TC-03-05', '헤더', async () => {
    const h = await a.locator('header').innerText();
    R.check('TC-03-05', '헤더: 시스템명, "홍길동(관리자 그룹)", 비밀번호 변경, 로그아웃', /기본 템플릿/.test(h) && h.includes('홍길동(관리자 그룹)') && h.includes('비밀번호 변경') && h.includes('로그아웃'), h);
  });
  await run('TC-03-02', '정렬 반영', async () => {
    await api(admin, 'POST', '/api/menus/save', { created: [], updated: [{ menuCd: 'BASE', menuNm: '기준정보', sortOrd: 0, useYn: true }], deleted: [] });
    await a.goto(B + '/users'); await U.W(a, 1000);
    const m = await U.menuText(a);
    await api(admin, 'POST', '/api/menus/save', { created: [], updated: [{ menuCd: 'BASE', menuNm: '기준정보', sortOrd: 2, useYn: true }], deleted: [] });
    R.check('TC-03-02', 'DB 대메뉴 정렬순서 변경(BASE=0) → 좌측 메뉴에서 기준정보가 먼저', m[0].group === '기준정보', m.map((x) => x.group));
  });
  // D-014
  async function dirtyCodes() {
    await U.gotoGrid(a, '/codes');
    await U.editText(a, 0, 0, 'cdNm', '변경중');
  }
  await run('TC-03-06', 'D-014 좌측 메뉴', async () => {
    await dirtyCodes();
    a.dialogs = []; a.dialogAnswer = 'dismiss';
    await a.locator('nav a', { hasText: '사용자 관리' }).click().catch(async () => { await a.locator('nav button', { hasText: '시스템 관리' }).click(); await a.locator('nav a', { hasText: '사용자 관리' }).click(); });
    await U.W(a, 800);
    const stay = path(a) === '/codes' && (await U.rows(a, 0))[0].cells._status === '수정';
    const d1 = [...a.dialogs];
    a.dialogs = []; a.dialogAnswer = 'accept';
    await a.locator('nav a', { hasText: '사용자 관리' }).click(); await U.W(a, 1200);
    R.check('TC-03-06', `미저장 변경 + 좌측 메뉴 클릭 → 확인 창 "${MSG_UNSAVED}", 취소 시 머묾(변경 유지), 확인 시 이동`, d1[0] === MSG_UNSAVED && stay && a.dialogs[0] === MSG_UNSAVED && path(a) === '/users', `${d1} stay=${stay} ${a.dialogs} ${path(a)}`);
    a.dialogAnswer = 'dismiss';
  });
  for (const [id, label, sel, dest] of [['TC-03-07a', '헤더 시스템명', 'header a:has-text("기본 템플릿")', '/'], ['TC-03-07b', '헤더 비밀번호 변경', 'header a:has-text("비밀번호 변경")', '/account/password'], ['TC-03-07c', '로그아웃', 'header button:has-text("로그아웃")', '/login']]) {
    await run(id, label, async () => {
      await dirtyCodes();
      a.dialogs = []; a.dialogAnswer = 'dismiss';
      await a.locator(sel).click(); await U.W(a, 800);
      const stay = path(a) === '/codes' && (await U.rows(a, 0))[0].cells._status === '수정';
      const d1 = [...a.dialogs];
      a.dialogs = []; a.dialogAnswer = 'accept';
      await a.locator(sel).click(); await U.W(a, 1500);
      const moved = dest === '/' ? path(a) === '/users' : path(a) === dest; // 시스템명(/)은 첫 허용 화면 /users 로
      R.check(id, `미저장 변경 + ${label} → 확인 창, 취소 시 머묾, 확인 시 이동(${dest})`, d1[0] === MSG_UNSAVED && stay && a.dialogs[0] === MSG_UNSAVED && moved, `${d1} stay=${stay} after=${path(a)}`);
      a.dialogAnswer = 'dismiss';
      if (dest === '/login') await U.uiLogin(a, 'admin@example.com', 'admin1234');
    });
  }
  await run('TC-03-08', '변경 없으면 확인 없음', async () => {
    await U.gotoGrid(a, '/codes');
    a.dialogs = [];
    await a.locator('nav button', { hasText: '시스템 관리' }).click(); await U.W(a, 300);
    await a.locator('nav a', { hasText: '사용자 관리' }).click(); await U.W(a, 1000);
    R.check('TC-03-08', '변경 없으면 메뉴 이동 시 확인 창 없음', a.dialogs.length === 0 && path(a) === '/users', `${a.dialogs} ${path(a)}`);
  });

  // ================= TS-04 =================
  await api(admin, 'POST', '/api/groups/save', { created: [{ grpCd: 'RO_GRP', grpNm: '조회 전용 그룹', roleCd: 'USER', sortOrd: 3, useYn: true, rmk: '' }, { grpCd: 'NONE_GRP', grpNm: '권한 없는 그룹', roleCd: 'USER', sortOrd: 4, useYn: true, rmk: '' }], updated: [], deleted: [] });
  await api(admin, 'POST', '/api/groups/RO_GRP/menus/save', { updated: [{ menuCd: 'SYS', menuDtlCd: 'USER', readYn: true, saveYn: false }, { menuCd: 'BASE', menuDtlCd: 'CODE', readYn: true, saveYn: false }] });
  await signup('조회전용', 'ro@test.com', 'password1');
  await signup('권한없음', 'none@test.com', 'password1');
  await api(admin, 'POST', '/api/users/save', { updated: [{ userId: uid('ro@test.com'), userNm: '조회전용', grpCd: 'RO_GRP' }, { userId: uid('none@test.com'), userNm: '권한없음', grpCd: 'NONE_GRP' }], deleted: [] });
  const ro = await U.newPage(browser);
  await U.uiLogin(ro, 'ro@test.com', 'password1');
  await run('TC-04-01', '조회 없음 메뉴 숨김', async () => {
    R.check('TC-04-02a', '조회 전용 사용자 로그인 → 첫 허용 화면 /users', path(ro) === '/users', path(ro));
    const m = await U.menuText(ro);
    await ro.locator('nav button', { hasText: '기준정보' }).click(); await U.W(ro);
    const m2 = await U.menuText(ro);
    R.check('TC-04-01', '조회 없는 화면(그룹·롤·메뉴 관리) 메뉴에 없음: 시스템 관리>사용자 관리, 기준정보>코드 관리만', m.length === 2 && m[0].items.join() === '사용자 관리*' && m2[1].items.join() === '코드 관리', [m, m2]);
  });
  await run('TC-04-02', '주소 진입 → 첫 허용 화면', async () => {
    const res = [];
    for (const u of ['/groups', '/roles', '/menus']) { await ro.goto(B + u); await U.W(ro, 1200); res.push(u + '→' + path(ro)); }
    R.check('TC-04-02', '조회 없는 화면(/groups·/roles·/menus) 주소 진입 → 첫 허용 화면 /users', res.every((x) => x.endsWith('→/users')), res);
  });
  await run('TC-04-04', '조회만 버튼 숨김', async () => {
    await U.gotoGrid(ro, '/codes');
    const names = await ro.locator('main button').allInnerTexts();
    R.check('TC-04-04a', '코드 관리 조회만: [행 추가]·[행 삭제]·[저장] 없음(위·아래), [조회]는 있음', !names.some((n) => /행 추가|행 삭제|저장/.test(n)) && names.includes('조회'), names);
    const r0 = await U.opensEditor(ro, 0, 0, 'cdNm');
    await U.clickRow(ro, 0, 'cd', 'REGION');
    const dtlN = (await U.rows(ro, 1)).length;
    const dtlT = await U.title(ro, 1);
    const r1 = await U.opensEditor(ro, 1, 0, 'dtlCdNm');
    const r2 = await U.opensEditor(ro, 0, 0, 'useYn');
    R.check('TC-04-05a', '코드 관리 조회만: 위·아래 grid 셀 더블클릭해도 편집기 안 열림', !r0 && !r1 && !r2, { r0, r1, r2 });
    R.check('TC-04-06a', '코드 관리 조회만: REGION 행 선택 시 상세코드 조회됨(6건)', dtlN === 6, `${dtlN} ${dtlT}`);
    await ro.fill('#keyword', 'REG'); await ro.getByRole('button', { name: '조회' }).click(); await U.W(ro, 1000);
    const rs = await U.rows(ro, 0);
    R.check('TC-04-06b', '코드 관리 조회만: 검색 동작(REG → REGION 1건)', rs.length === 1 && rs[0].cells.cd === 'REGION', rs.map((x) => x.cells.cd));
    await U.gotoGrid(ro, '/users');
    const n2 = await ro.locator('main button').allInnerTexts();
    const e = await U.opensEditor(ro, 0, 0, 'userNm');
    R.check('TC-04-04b', '사용자 관리 조회만: [행 삭제]·[저장] 없음, 이름 셀 편집 불가', !n2.some((n) => /행 삭제|저장/.test(n)) && !e, { n2, e });
  });
  const none = await U.newPage(browser);
  await run('TC-04-08', '권한 없음 안내', async () => {
    await U.uiLogin(none, 'none@test.com', 'password1');
    const t = await none.locator('main').innerText();
    const m = await U.menuText(none);
    R.check('TC-04-08', '쓸 수 있는 화면이 없는 사용자 → "사용할 수 있는 화면이 없습니다. 관리자에게 문의하세요.", 메뉴 없음', t.includes('사용할 수 있는 화면이 없습니다. 관리자에게 문의하세요.') && m.length === 0, { t, m });
    await none.goto(B + '/codes'); await U.W(none, 1200);
    const g = await none.locator('main .ag-root-wrapper').count();
    R.check('TC-04-08b', '권한 없는 사용자가 /codes 주소 진입 → 코드 화면 안 보임(안내 화면)', g === 0 && (await none.locator('main').innerText()).includes('사용할 수 있는 화면이 없습니다'), `${path(none)} grids=${g}`);
    await none.goto(B + '/account/password'); await U.W(none, 1000);
    R.check('TC-04-09', '권한 없는 사용자도 비밀번호 변경 화면 사용 가능', path(none) === '/account/password' && (await none.locator('#currentPassword').count()) === 1, path(none));
  });

  // ================= TS-05 (화면) =================
  await run('TC-05-07', '로그인 유지 중 메뉴 반영', async () => {
    await U.gotoGrid(ro, '/users');
    await api(admin, 'POST', '/api/groups/RO_GRP/menus/save', { updated: [{ menuCd: 'SYS', menuDtlCd: 'ROLE', readYn: true, saveYn: false }] });
    await ro.locator('nav button', { hasText: '기준정보' }).click(); await U.W(ro, 300);
    await ro.locator('nav a', { hasText: '코드 관리' }).click(); await U.W(ro, 1500);
    await ro.locator('nav button', { hasText: '시스템 관리' }).click(); await U.W(ro, 300);
    const m = await U.menuText(ro);
    const added = JSON.stringify(m).includes('롤 관리');
    await ro.locator('nav a', { hasText: '롤 관리' }).click(); await U.W(ro, 1500);
    const onRoles = path(ro) === '/roles' && (await U.rows(ro, 0)).length >= 2;
    await api(admin, 'POST', '/api/groups/RO_GRP/menus/save', { updated: [{ menuCd: 'SYS', menuDtlCd: 'ROLE', readYn: false, saveYn: false }] });
    await ro.locator('nav a', { hasText: '사용자 관리' }).click(); await U.W(ro, 1500);
    const m2 = await U.menuText(ro);
    await ro.goto(B + '/roles'); await U.W(ro, 1200);
    R.check('TC-05-07', '로그인 유지 중 권한 추가 → 다음 화면 이동 때 메뉴에 롤 관리 표시·열림, 제거 → 메뉴에서 빠지고 주소 진입 시 /users', added && onRoles && !JSON.stringify(m2).includes('롤 관리') && path(ro) === '/users', { m, onRoles, m2, after: path(ro) });
  });

  // ================= TS-06 (화면) =================
  await run('TC-06-05', '최고 레벨 미사용 메뉴', async () => {
    await api(admin, 'POST', '/api/menus/SYS/details/save', { created: [], updated: [{ menuCd: 'SYS', menuDtlCd: 'ROLE', menuDtlNm: '롤 관리', menuUrl: '/roles', sortOrd: 3, useYn: false }], deleted: [] });
    await a.goto(B + '/users'); await U.W(a, 1200);
    const m = await U.menuText(a);
    await a.goto(B + '/roles'); await U.W(a, 1200);
    const p1 = path(a);
    await U.gotoGrid(a, '/menus');
    await U.clickRow(a, 0, 'menuCd', 'SYS');
    const rs = await U.rows(a, 1);
    const role = rs.find((x) => x.cells.menuDtlCd === 'ROLE');
    R.check('TC-06-05', '롤 관리 소메뉴 미사용 → 관리자 메뉴에서 빠짐, /roles 진입 시 /users, 메뉴 관리에서는 미사용으로 보임', !JSON.stringify(m).includes('롤 관리') && p1 === '/users' && role?.cells.useYn === '미사용', { m, p1, role: role?.cells });
    await api(admin, 'POST', '/api/menus/SYS/details/save', { created: [], updated: [{ menuCd: 'SYS', menuDtlCd: 'ROLE', menuDtlNm: '롤 관리', menuUrl: '/roles', sortOrd: 3, useYn: true }], deleted: [] });
  });
  await run('TC-06-06', '최고 레벨 전체 화면', async () => {
    const res = [];
    for (const u of ['/users', '/groups', '/roles', '/menus', '/codes']) {
      await U.gotoGrid(a, u);
      const names = await a.locator('main button').allInnerTexts();
      res.push(u + ':' + (path(a) === u) + ':' + names.includes('저장'));
    }
    R.check('TC-06-06', '관리자(레벨 9, 권한 행 없음) → 5개 화면 모두 열리고 [저장] 있음', res.every((x) => x.endsWith(':true:true')), res);
  });

  await browser.close();
  R.save();
})().catch((e) => { console.error(e); R.save(); process.exit(1); });
