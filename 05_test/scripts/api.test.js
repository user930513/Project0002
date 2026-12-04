// T-008/T-012 API·DB 테스트 (TS-01, TS-02, TS-04~TS-12 중 API로 확인하는 부분). T-012: 아이디 로그인, D-031 확정 항목 판정
// 실행: node api.test.js   (서버 http://localhost:3307, DB는 시작 시 reset.sh)
const { psql, reset, api, login, signup, uid, Recorder } = require('./lib');
const R = new Recorder('api');
const snap = (t) => psql(`SELECT * FROM ${t} ORDER BY 1,2`);
const snapAll = () => ['user_mst', 'role_mst', 'user_grp', 'menu_mst', 'menu_dtl', 'menu_user_role', 'cd_mst', 'cd_dtl'].map((t) => t + ':' + psql(`SELECT * FROM ${t} ORDER BY 1,2`)).join('\n');
const s = (r) => `${r.status} ${JSON.stringify(r.json).slice(0, 300)}`;
const G = (grpCd, grpNm, roleCd, o = {}) => ({ grpCd, grpNm, roleCd, sortOrd: 9, useYn: true, rmk: '', ...o });
const RL = (roleCd, roleNm, roleLvl, o = {}) => ({ roleCd, roleNm, roleLvl, sortOrd: 9, useYn: true, rmk: '', ...o });
const CD = (cd, cdNm, o = {}) => ({ cd, cdNm, sortOrd: 9, useYn: true, rmk: '', ...o });
const DT = (dtlCd, dtlCdNm, o = {}) => ({ dtlCd, dtlCdNm, sortOrd: 9, useYn: true, rmk: '', ...o });
const MM = (menuCd, menuNm, o = {}) => ({ menuCd, menuNm, sortOrd: 9, useYn: true, ...o });
const MD = (menuCd, menuDtlCd, menuDtlNm, menuUrl, o = {}) => ({ menuCd, menuDtlCd, menuDtlNm, menuUrl, sortOrd: 9, useYn: true, ...o });
// 거절 검사: 기대 코드 + DB 무변경
async function rejects(id, desc, cookie, path, body, codes = [400]) {
  const before = snapAll();
  const r = await api(cookie, 'POST', path, body);
  const after = snapAll();
  return R.check(id, desc, codes.includes(r.status) && before === after, `${s(r)} dbUnchanged=${before === after}`);
}
// 설계서에 규정이 없는 동작: 판정하지 않고 실제 응답과 DB 변화만 기록
async function observe(id, desc, cookie, path, body) {
  const before = snapAll();
  const r = await api(cookie, 'POST', path, body);
  R.note(id, '참고(판정 보류): ' + desc, `${s(r)} dbChanged=${before !== snapAll()}`);
}
async function perm(admin, grpCd, list) {
  // list: [[menuCd, menuDtlCd, read, save]]
  return api(admin, 'POST', `/api/groups/${grpCd}/menus/save`, { updated: list.map(([menuCd, menuDtlCd, readYn, saveYn]) => ({ menuCd, menuDtlCd, readYn, saveYn })) });
}

(async () => {
  reset();
  const admin = await login('admin', 'admin1234');

  // ---------------- TS-01 인증 (API) ----------------
  // T-012: 로그인은 아이디(R-017), 이메일은 선택. 아이디 규칙·이메일 선택 세부는 TS-14(api2.test.js)
  {
    let r = await signup('테스트일', 'testu1', 'password1', 'u1@test.com');
    R.check('TC-01-05a', '회원가입 API 정상(아이디 testu1, 이메일 입력) → 성공 응답, user_mst에 생성', r.status >= 200 && r.status < 300 && psql("SELECT login_id||'/'||email FROM user_mst WHERE login_id='testu1'") === 'testu1/u1@test.com', s(r));
    await rejects('TC-01-06b', '회원가입 API 아이디 중복(testu1) → 거절, DB 무변경', null, '/api/auth/signup', { loginId: 'testu1', name: '중복', email: '', password: 'password1', passwordConfirm: 'password1' }, [400, 409]);
    await rejects('TC-01-01b', '회원가입 API 아이디 빈 값 → 400, DB 무변경', null, '/api/auth/signup', { loginId: '', name: 'a', email: '', password: 'password1', passwordConfirm: 'password1' });
    await rejects('TC-01-01c', '회원가입 API 이름 빈 값 → 400, DB 무변경', null, '/api/auth/signup', { loginId: 'noname1', name: '', email: '', password: 'password1', passwordConfirm: 'password1' });
    await rejects('TC-01-02b', '회원가입 API 이메일 형식 오류 → 400, DB 무변경', null, '/api/auth/signup', { loginId: 'bademail1', name: 'a', email: 'bad-email', password: 'password1', passwordConfirm: 'password1' });
    await rejects('TC-01-03b', '회원가입 API 비밀번호 7자 → 400, DB 무변경', null, '/api/auth/signup', { loginId: 'short7', name: 'a', email: '', password: 'pass123', passwordConfirm: 'pass123' });
    await rejects('TC-01-04b', '회원가입 API 비밀번호 확인 불일치 → 400, DB 무변경', null, '/api/auth/signup', { loginId: 'mismatch1', name: 'a', email: '', password: 'password1', passwordConfirm: 'password2' });

    const h = psql("SELECT pwd_hash FROM user_mst WHERE login_id='testu1'");
    const ha = psql("SELECT pwd_hash FROM user_mst WHERE login_id='admin'");
    R.check('TC-01-15', '비밀번호는 해시로 저장(평문 아님, 평문 포함 안 함)', h && h !== 'password1' && !h.includes('password1') && ha !== 'admin1234' && !ha.includes('admin1234'), `u1 hash len=${h.length}`);

    const r1 = await api(null, 'POST', '/api/auth/login', { loginId: 'testu1', password: 'wrongpass' });
    const r2 = await api(null, 'POST', '/api/auth/login', { loginId: 'nouser99', password: 'wrongpass' });
    const msg = '아이디 또는 비밀번호가 올바르지 않습니다.';
    R.check('TC-01-11', `로그인 실패: 틀린 비밀번호와 없는 아이디가 같은 문구 "${msg}", 401(D-036), 쿠키 없음`, r1.status === 401 && r2.status === 401 && r1.json.message === msg && r2.json.message === msg && !r1.setCookie && !r2.setCookie, `${s(r1)} / ${s(r2)}`);
    psql("UPDATE user_mst SET login_fail_cnt=0 WHERE login_id='testu1'"); // 위 실패 1회 되돌림 (잠금 검사는 TS-15)

    // 미로그인 API 401
    const gets = ['/api/users', '/api/codes', '/api/codes/REGION/details', '/api/groups', '/api/groups/DEFAULT/menus', '/api/roles', '/api/menus', '/api/menus/SYS/details', '/api/auth/me', '/api/auth/menus'];
    const posts = ['/api/users/save', '/api/codes/save', '/api/codes/REGION/details/save', '/api/groups/save', '/api/groups/DEFAULT/menus/save', '/api/roles/save', '/api/menus/save', '/api/menus/SYS/details/save', '/api/auth/password'];
    const bad = [];
    const before = snapAll();
    for (const p of gets) { const x = await api(null, 'GET', p); if (x.status !== 401) bad.push(p + ' ' + x.status); }
    for (const p of posts) { const x = await api(null, 'POST', p, { created: [CD('ZZ', 'zz')], updated: [], deleted: [{ cd: 'REGION' }] }); if (x.status !== 401) bad.push('POST ' + p + ' ' + x.status); }
    const forged = await api('bt_session=eyJ1c2VySWQiOjF9.forged', 'GET', '/api/users');
    if (forged.status !== 401) bad.push('forged cookie ' + forged.status);
    R.check('TC-01-14', '미로그인(및 위조 쿠키) 상태 API 20개 → 모두 401, DB 무변경', bad.length === 0 && before === snapAll(), bad);

    // 비밀번호 변경 API
    const u1 = await login('testu1', 'password1');
    const h0 = psql("SELECT pwd_hash FROM user_mst WHERE login_id='testu1'");
    let x = await api(u1, 'POST', '/api/auth/password', { currentPassword: 'wrongpass1', newPassword: 'newpass123', newPasswordConfirm: 'newpass123' });
    R.check('TC-01-16b', '비밀번호 변경 API 현재 비밀번호 틀림 → 4xx, 해시 그대로', x.status >= 400 && x.status < 500 && h0 === psql("SELECT pwd_hash FROM user_mst WHERE login_id='testu1'"), s(x));
    x = await api(u1, 'POST', '/api/auth/password', { currentPassword: 'password1', newPassword: 'short7a', newPasswordConfirm: 'short7a' });
    R.check('TC-01-16c', '비밀번호 변경 API 새 비밀번호 7자 → 400, 해시 그대로', x.status === 400 && h0 === psql("SELECT pwd_hash FROM user_mst WHERE login_id='testu1'"), s(x));
    x = await api(u1, 'POST', '/api/auth/password', { currentPassword: 'password1', newPassword: 'newpass123', newPasswordConfirm: 'newpass124' });
    R.check('TC-01-16d', '비밀번호 변경 API 확인 불일치 → 400, 해시 그대로', x.status === 400 && h0 === psql("SELECT pwd_hash FROM user_mst WHERE login_id='testu1'"), s(x));
    x = await api(u1, 'POST', '/api/auth/password', { currentPassword: 'password1', newPassword: 'newpass123', newPasswordConfirm: 'newpass123' });
    const okNew = await api(null, 'POST', '/api/auth/login', { loginId: 'testu1', password: 'newpass123' });
    const okOld = await api(null, 'POST', '/api/auth/login', { loginId: 'testu1', password: 'password1' });
    R.check('TC-01-17b', '비밀번호 변경 API 정상 → 새 비밀번호 로그인 성공, 옛 비밀번호 실패', x.status === 200 && okNew.status === 200 && okOld.status !== 200, `${s(x)} new=${okNew.status} old=${okOld.status}`);
    psql("UPDATE user_mst SET login_fail_cnt=0 WHERE login_id='testu1'");

    // 로그아웃 API
    const lo = await api(u1, 'POST', '/api/auth/logout');
    R.check('TC-01-12b', '로그아웃 API → 쿠키 삭제(Set-Cookie 만료)', lo.status === 200 && /bt_session=;|Max-Age=0|Expires=Thu, 01 Jan 1970/i.test(lo.setCookie || ''), `${lo.status} ${lo.setCookie}`);
  }

  // ---------------- TS-02 회원가입 그룹 (API) ----------------
  {
    R.check('TC-02-01', '가입 사용자 grp_cd = DEFAULT', psql("SELECT grp_cd FROM user_mst WHERE login_id='testu1'") === 'DEFAULT');
    const u1 = await login('testu1', 'newpass123');
    const m = await api(u1, 'GET', '/api/auth/menus');
    const items = m.json.menus.flatMap((g) => g.items.map((i) => g.menuNm + '>' + i.menuDtlNm));
    R.check('TC-02-03b', '가입 사용자 /api/auth/menus = 기준정보>코드 관리만', JSON.stringify(items) === JSON.stringify(['기준정보>코드 관리']), items);
    const me = await api(u1, 'GET', '/api/auth/me');
    R.check('TC-02-04b', '/api/auth/me 이름·그룹명', me.json.userNm === '테스트일' && me.json.grpNm === '기본 그룹', me.json);
  }

  // ---------------- TS-04 화면 권한 (API) ----------------
  // RO_GRP: 롤 USER, 사용자 관리·코드 관리 조회만
  {
    let r = await api(admin, 'POST', '/api/groups/save', { created: [G('RO_GRP', '조회 전용 그룹', 'USER')], updated: [], deleted: [] });
    R.check('TC-04-00', '준비: 조회 전용 그룹 RO_GRP 생성', r.status === 200, s(r));
    r = await perm(admin, 'RO_GRP', [['SYS', 'USER', true, false], ['BASE', 'CODE', true, false]]);
    R.check('TC-04-00b', '준비: RO_GRP 사용자 관리·코드 관리 조회만', r.status === 200 && psql("SELECT count(*) FROM menu_user_role WHERE grp_cd='RO_GRP' AND read_yn AND NOT save_yn") === '2', s(r));
    await signup('조회전용', 'rouser', 'password1');
    r = await api(admin, 'POST', '/api/users/save', { updated: [{ userId: uid('rouser'), userNm: '조회전용', grpCd: 'RO_GRP' }], deleted: [] });
    R.check('TC-04-00c', '준비: ro@test.com 을 RO_GRP로', r.status === 200 && psql("SELECT grp_cd FROM user_mst WHERE login_id='rouser'") === 'RO_GRP', s(r));
    const ro = await login('rouser', 'password1');

    const m = await api(ro, 'GET', '/api/auth/menus');
    const urls = m.json.menus.flatMap((g) => g.items.map((i) => i.menuUrl));
    R.check('TC-04-01b', '조회 없는 화면은 메뉴 API에서 빠짐 (/users, /codes 만)', JSON.stringify(urls) === '["/users","/codes"]', urls);
    R.check('TC-04-04b', '/api/auth/menus screens: /users·/codes read=true save=false', m.json.screens['/users']?.read === true && m.json.screens['/users']?.save === false && m.json.screens['/codes']?.save === false, m.json.screens);

    const bad = [];
    for (const p of ['/api/roles', '/api/menus', '/api/menus/SYS/details', '/api/groups/DEFAULT/menus']) { const x = await api(ro, 'GET', p); if (x.status !== 403) bad.push(p + ' ' + x.status); }
    R.check('TC-04-03', '조회 권한 없는 화면의 조회 API → 403 (롤·메뉴·그룹 화면 권한)', bad.length === 0, bad);
    await rejects('TC-04-03b', '조회 권한 없는 화면 저장 API(롤 저장) → 403, DB 무변경', ro, '/api/roles/save', { created: [RL('X', 'x', 1)], updated: [], deleted: [] }, [403]);
    await rejects('TC-04-03c', '조회 권한 없는 화면 저장 API(그룹 권한 저장) → 403, DB 무변경', ro, '/api/groups/RO_GRP/menus/save', { updated: [{ menuCd: 'SYS', menuDtlCd: 'GRP', readYn: true, saveYn: true }] }, [403]);
    await rejects('TC-04-03d', '조회 권한 없는 화면 저장 API(메뉴 저장) → 403, DB 무변경', ro, '/api/menus/save', { created: [MM('X', 'x')], updated: [], deleted: [] }, [403]);
    const ok = [];
    for (const p of ['/api/users', '/api/codes', '/api/codes/REGION/details']) { const x = await api(ro, 'GET', p); ok.push(p + ' ' + x.status); }
    R.check('TC-04-06b', '조회만 있는 화면 조회 API → 200', ok.every((x) => x.endsWith(' 200')), ok);
    const g = await api(ro, 'GET', '/api/groups');
    R.check('TC-04-10', '사용자 관리 조회 권한으로 그룹 목록 API 조회 허용 (기술 5장)', g.status === 200, s(g));
    await rejects('TC-04-07', '조회만: 코드 저장 API → 403, DB 무변경', ro, '/api/codes/save', { created: [CD('RO_X', 'x')], updated: [], deleted: [] }, [403]);
    await rejects('TC-04-07b', '조회만: 상세코드 저장 API → 403, DB 무변경', ro, '/api/codes/REGION/details/save', { created: [], updated: [], deleted: [{ cd: 'REGION', dtlCd: 'SEOUL' }] }, [403]);
    await rejects('TC-04-07c', '조회만: 사용자 저장 API → 403, DB 무변경', ro, '/api/users/save', { updated: [{ userId: uid('rouser'), userNm: '바꿈', grpCd: 'ADMIN_GRP' }], deleted: [] }, [403]);
    await rejects('TC-04-07d', '조회만: 그룹 저장 API → 403, DB 무변경', ro, '/api/groups/save', { created: [G('X', 'x', 'ADMIN')], updated: [], deleted: [] }, [403]);

    // 롤 목록: 그룹 관리 조회 권한으로 허용 (GRP_RO 그룹)
    await api(admin, 'POST', '/api/groups/save', { created: [G('GV_GRP', '그룹조회', 'USER')], updated: [], deleted: [] });
    await perm(admin, 'GV_GRP', [['SYS', 'GRP', true, false]]);
    await signup('그룹조회', 'gvuser', 'password1');
    await api(admin, 'POST', '/api/users/save', { updated: [{ userId: uid('gvuser'), userNm: '그룹조회', grpCd: 'GV_GRP' }], deleted: [] });
    const gv = await login('gvuser', 'password1');
    const rr = await api(gv, 'GET', '/api/roles');
    R.check('TC-04-10b', '그룹 관리 조회 권한으로 롤 목록 API 조회 허용 (기술 5장)', rr.status === 200, s(rr));
    await rejects('TC-04-10c', '그룹 관리 조회만: 롤 저장 API → 403, DB 무변경', gv, '/api/roles/save', { created: [RL('X', 'x', 1)], updated: [], deleted: [] }, [403]);
  }

  // ---------------- TS-05 즉시 반영 ----------------
  {
    const ro = await login('rouser', 'password1'); // RO_GRP (USER 롤) 사용자, 로그인 유지
    let r = await api(ro, 'GET', '/api/roles');
    const b0 = r.status;
    await perm(admin, 'RO_GRP', [['SYS', 'ROLE', true, false]]);
    r = await api(ro, 'GET', '/api/roles');
    let m = await api(ro, 'GET', '/api/auth/menus');
    R.check('TC-05-01', '그룹 권한 추가(롤 관리 조회) → 같은 쿠키의 다음 요청에서 200·메뉴 표시', b0 === 403 && r.status === 200 && JSON.stringify(m.json).includes('/roles'), `before=${b0} after=${r.status}`);
    await perm(admin, 'RO_GRP', [['SYS', 'ROLE', false, false]]);
    r = await api(ro, 'GET', '/api/roles');
    m = await api(ro, 'GET', '/api/auth/menus');
    R.check('TC-05-02', '그룹 권한 제거 → 다음 요청 403·메뉴 숨김', r.status === 403 && !JSON.stringify(m.json.menus).includes('/roles'), s(r));

    // 그룹 롤 변경: USER → ADMIN(레벨 9)
    const grp = (o) => G('RO_GRP', '조회 전용 그룹', 'USER', o);
    r = await api(admin, 'POST', '/api/groups/save', { created: [], updated: [grp({ roleCd: 'ADMIN' })], deleted: [] });
    let x = await api(ro, 'GET', '/api/menus');
    let y = await api(ro, 'POST', '/api/codes/save', { created: [CD('LV9_TMP', '임시')], updated: [], deleted: [] });
    R.check('TC-05-03', '그룹 롤을 최고 레벨로 변경 → 다음 요청에서 모든 화면 조회·저장', r.status === 200 && x.status === 200 && y.status === 200, `${s(r)} menus=${x.status} save=${y.status}`);
    await api(admin, 'POST', '/api/codes/save', { created: [], updated: [], deleted: [{ cd: 'LV9_TMP' }] });
    r = await api(admin, 'POST', '/api/groups/save', { created: [], updated: [grp()], deleted: [] });
    x = await api(ro, 'GET', '/api/menus');
    R.check('TC-05-03b', '그룹 롤을 USER로 되돌림 → 다음 요청 403', r.status === 200 && x.status === 403, `${s(r)} ${x.status}`);

    // 그룹 미사용
    r = await api(admin, 'POST', '/api/groups/save', { created: [], updated: [grp({ useYn: false })], deleted: [] });
    x = await api(ro, 'GET', '/api/codes');
    m = await api(ro, 'GET', '/api/auth/menus');
    R.check('TC-05-04', '그룹 미사용 → 화면 권한 없음(조회 API 403, 메뉴 비어 있음)', r.status === 200 && x.status === 403 && m.json.menus.length === 0, `${s(r)} codes=${x.status} menus=${JSON.stringify(m.json.menus)}`);
    await api(admin, 'POST', '/api/groups/save', { created: [], updated: [grp()], deleted: [] });

    // 롤 미사용: RO_GRP 전용 롤 RO_ROLE 사용
    await api(admin, 'POST', '/api/roles/save', { created: [RL('RO_ROLE', '조회롤', 2)], updated: [], deleted: [] });
    await api(admin, 'POST', '/api/groups/save', { created: [], updated: [grp({ roleCd: 'RO_ROLE' })], deleted: [] });
    x = await api(ro, 'GET', '/api/codes');
    r = await api(admin, 'POST', '/api/roles/save', { created: [], updated: [RL('RO_ROLE', '조회롤', 2, { useYn: false })], deleted: [] });
    y = await api(ro, 'GET', '/api/codes');
    R.check('TC-05-05', '롤 미사용 → 그 롤 그룹의 화면 권한 없음(다음 요청 403)', x.status === 200 && r.status === 200 && y.status === 403, `before=${x.status} ${s(r)} after=${y.status}`);
    await api(admin, 'POST', '/api/roles/save', { created: [], updated: [RL('RO_ROLE', '조회롤', 2)], deleted: [] });

    // 소메뉴 미사용 (CODE)
    r = await api(admin, 'POST', '/api/menus/BASE/details/save', { created: [], updated: [MD('BASE', 'CODE', '코드 관리', '/codes', { sortOrd: 1, useYn: false })], deleted: [] });
    x = await api(ro, 'GET', '/api/codes');
    m = await api(ro, 'GET', '/api/auth/menus');
    R.check('TC-05-06', '소메뉴 미사용 → 다음 요청에서 그 화면 API 403·메뉴 숨김(대메뉴도 감춤)', r.status === 200 && x.status === 403 && !JSON.stringify(m.json).includes('/codes') && !JSON.stringify(m.json.menus).includes('기준정보'), `${s(r)} codes=${x.status}`);
    await api(admin, 'POST', '/api/menus/BASE/details/save', { created: [], updated: [MD('BASE', 'CODE', '코드 관리', '/codes', { sortOrd: 1 })], deleted: [] });
    // 대메뉴 미사용 (BASE)
    r = await api(admin, 'POST', '/api/menus/save', { created: [], updated: [MM('BASE', '기준정보', { sortOrd: 2, useYn: false })], deleted: [] });
    x = await api(ro, 'GET', '/api/codes');
    R.check('TC-05-06b', '대메뉴 미사용 → 그 아래 화면 API 403', r.status === 200 && x.status === 403, `${s(r)} codes=${x.status}`);
    await api(admin, 'POST', '/api/menus/save', { created: [], updated: [MM('BASE', '기준정보', { sortOrd: 2 })], deleted: [] });
    x = await api(ro, 'GET', '/api/codes');
    R.check('TC-05-06c', '대메뉴 사용으로 되돌림 → 다시 200', x.status === 200, x.status);
  }

  // ---------------- TS-06 최고 레벨 ----------------
  {
    R.check('TC-06-01', '기초: ADMIN_GRP에는 menu_user_role 행 없음', psql("SELECT count(*) FROM menu_user_role WHERE grp_cd='ADMIN_GRP'") === '0');
    const m = await api(admin, 'GET', '/api/auth/menus');
    const all = ['/users', '/groups', '/roles', '/menus', '/codes'];
    R.check('TC-06-01b', '레벨 9 그룹(권한 행 없음) → 모든 화면 read·save', all.every((u) => m.json.screens[u]?.read && m.json.screens[u]?.save), m.json.screens);
    // 새 레벨 9 롤 + 새 그룹
    await api(admin, 'POST', '/api/roles/save', { created: [RL('SUPER2', '슈퍼2', 9)], updated: [], deleted: [] });
    await api(admin, 'POST', '/api/groups/save', { created: [G('SUP_GRP', '슈퍼그룹', 'SUPER2')], updated: [], deleted: [] });
    await signup('슈퍼', 'supuser', 'password1');
    await api(admin, 'POST', '/api/users/save', { updated: [{ userId: uid('supuser'), userNm: '슈퍼', grpCd: 'SUP_GRP' }], deleted: [] });
    const sup = await login('supuser', 'password1');
    const bad = [];
    for (const p of ['/api/users', '/api/groups', '/api/roles', '/api/menus', '/api/codes']) { const x = await api(sup, 'GET', p); if (x.status !== 200) bad.push(p + x.status); }
    const sv = await api(sup, 'POST', '/api/codes/save', { created: [CD('SUP_TMP', 'x')], updated: [], deleted: [] });
    R.check('TC-06-02', 'ADMIN 외 새 레벨 9 롤의 그룹 → 권한 행 없이 모든 화면 조회·저장', bad.length === 0 && sv.status === 200, `${bad} save=${sv.status}`);
    await api(sup, 'POST', '/api/codes/save', { created: [], updated: [], deleted: [{ cd: 'SUP_TMP' }] });
    // 미사용 소메뉴: 최고 레벨도 사용 불가 (사용자 관리 /users 로 확인: 그룹·롤 목록 API는 다른 화면 권한으로도 허용되므로 제외)
    let r = await api(admin, 'POST', '/api/menus/SYS/details/save', { created: [], updated: [MD('SYS', 'USER', '사용자 관리', '/users', { sortOrd: 1, useYn: false })], deleted: [] });
    const x = await api(admin, 'GET', '/api/users');
    const mm = await api(admin, 'GET', '/api/auth/menus');
    R.check('TC-06-03', '소메뉴(사용자 관리) 미사용 → 최고 레벨도 조회 API 403·메뉴에서 빠짐', r.status === 200 && x.status === 403 && !JSON.stringify(mm.json.menus).includes('/users'), `${s(r)} users=${x.status}`);
    await rejects('TC-06-03b', '미사용 소메뉴(사용자 관리) 저장 API → 최고 레벨도 403, DB 무변경', admin, '/api/users/save', { updated: [{ userId: uid('rouser'), userNm: '바뀜', grpCd: 'RO_GRP' }], deleted: [] }, [403]);
    await api(admin, 'POST', '/api/menus/SYS/details/save', { created: [], updated: [MD('SYS', 'USER', '사용자 관리', '/users', { sortOrd: 1 })], deleted: [] });
    r = await api(admin, 'POST', '/api/menus/SYS/details/save', { created: [], updated: [MD('SYS', 'ROLE', '롤 관리', '/roles', { sortOrd: 3, useYn: false })], deleted: [] });
    const rg = await api(admin, 'GET', '/api/roles');
    R.check('TC-06-03c', '소메뉴(롤 관리) 미사용이어도 롤 목록 조회는 그룹 관리 조회 권한으로 허용(기술 5장) → 200', r.status === 200 && rg.status === 200, `roles=${rg.status}`);
    await rejects('TC-06-03d', '미사용 소메뉴(롤 관리) 저장 API → 최고 레벨도 403, DB 무변경', admin, '/api/roles/save', { created: [RL('Z9', 'z', 1)], updated: [], deleted: [] }, [403]);
    await api(admin, 'POST', '/api/menus/SYS/details/save', { created: [], updated: [MD('SYS', 'ROLE', '롤 관리', '/roles', { sortOrd: 3 })], deleted: [] });
    // 대메뉴 BASE 미사용 → /codes 사용 불가, 메뉴 관리는 사용 가능(미사용 메뉴 조회 가능)
    r = await api(admin, 'POST', '/api/menus/save', { created: [], updated: [MM('BASE', '기준정보', { sortOrd: 2, useYn: false })], deleted: [] });
    const c = await api(admin, 'GET', '/api/codes');
    const mn = await api(admin, 'GET', '/api/menus');
    const md = await api(admin, 'GET', '/api/menus/BASE/details');
    R.check('TC-06-04', '대메뉴 미사용 → 최고 레벨도 그 화면 403, 메뉴 관리는 계속 사용(미사용 대메뉴의 소메뉴도 조회)', r.status === 200 && c.status === 403 && mn.status === 200 && md.status === 200 && md.json.items?.length === 1, `codes=${c.status} menus=${mn.status} dtl=${md.status}`);
    r = await api(admin, 'POST', '/api/menus/save', { created: [], updated: [MM('BASE', '기준정보', { sortOrd: 2, useYn: true })], deleted: [] });
    R.check('TC-06-04b', '메뉴 관리에서 미사용 대메뉴를 다시 사용으로 되살림', r.status === 200 && (await api(admin, 'GET', '/api/codes')).status === 200, s(r));
  }

  // ---------------- TS-07 사용자 관리 (API) ----------------
  {
    const adminId = uid('admin');
    let r = await api(admin, 'GET', '/api/users');
    const hashes = psql('SELECT pwd_hash FROM user_mst').split('\n');
    R.check('TC-07-01b', '사용자 조회 API에 비밀번호 해시가 없음(pwdHash 필드 없음, 해시 값 없음)', r.status === 200 && r.json.items.every((i) => !('pwdHash' in i) && !('pwd_hash' in i)) && hashes.every((h) => !JSON.stringify(r.json).includes(h)), Object.keys(r.json.items[0]));
    const ids = r.json.items.map((i) => i.userId);
    R.check('TC-07-01c', '사용자 조회 순서는 사용자 번호(user_id, 가입 순) (SCR-004, D-031 ⑤)', ids.length > 1 && JSON.stringify(ids) === JSON.stringify([...ids].sort((x, y) => x - y)), ids);
    r = await api(admin, 'GET', '/api/users?keyword=' + encodeURIComponent('조회전'));
    R.check('TC-07-02b', '검색: 이름 부분 일치(조회전) → 조회전용만', r.json.items.map((i) => i.loginId).join() === 'rouser', r.json.items.map((i) => i.loginId));
    r = await api(admin, 'GET', '/api/users?keyword=EXAMPLE');
    const r2c = await api(admin, 'GET', '/api/users?keyword=ROUS');
    R.check('TC-07-02c', '검색은 대소문자 구분 안 함: EXAMPLE → admin(이메일 admin@example.com), ROUS → rouser(아이디) (SCR-004, D-031 ③)', r.json.items.map((i) => i.loginId).join() === 'admin' && r2c.json.items.map((i) => i.loginId).join() === 'rouser', [r.json.items.map((i) => i.loginId), r2c.json.items.map((i) => i.loginId)]);
    r = await api(admin, 'GET', '/api/users?keyword=testu');
    R.check('TC-07-02f', '검색: 아이디 부분 일치(testu) → testu1', r.json.items.map((i) => i.loginId).join() === 'testu1', r.json.items.map((i) => i.loginId));
    r = await api(admin, 'GET', '/api/users?grpCd=DEFAULT');
    R.check('TC-07-02d', '검색: 그룹 DEFAULT → testu1만', r.json.items.map((i) => i.loginId).join() === 'testu1', r.json.items.map((i) => i.loginId));
    r = await api(admin, 'GET', '/api/users?grpCd=');
    R.check('TC-07-02e', '검색: 그룹 빈 값 → 전체', r.json.items.length === Number(psql('SELECT count(*) FROM user_mst')), r.json.items.length);

    const u1 = uid('testu1');
    const before = psql(`SELECT reg_dt, upd_dt FROM user_mst WHERE user_id=${u1}`).split('|');
    await new Promise((z) => setTimeout(z, 1100));
    r = await api(admin, 'POST', '/api/users/save', { updated: [{ userId: u1, userNm: '테스트일수정', grpCd: 'RO_GRP' }], deleted: [] });
    const after = psql(`SELECT user_nm, grp_cd, reg_dt, upd_dt FROM user_mst WHERE user_id=${u1}`).split('|');
    R.check('TC-07-04b', '사용자 이름·그룹 수정 API → DB 반영, 수정일시 갱신, 등록일시 그대로', r.status === 200 && after[0] === '테스트일수정' && after[1] === 'RO_GRP' && after[2] === before[0] && after[3] !== before[1], after);
    await rejects('TC-07-08b', '사용자 이름 빈 값 → 400, DB 무변경', admin, '/api/users/save', { updated: [{ userId: u1, userNm: '  ', grpCd: 'DEFAULT' }], deleted: [] });
    await rejects('TC-07-08c', '사용자 이름 101자 → 400, DB 무변경', admin, '/api/users/save', { updated: [{ userId: u1, userNm: 'a'.repeat(101), grpCd: 'DEFAULT' }], deleted: [] });
    r = await api(admin, 'POST', '/api/users/save', { updated: [{ userId: u1, userNm: 'a'.repeat(100), grpCd: 'DEFAULT' }], deleted: [] });
    R.check('TC-07-08d', '사용자 이름 100자 → 저장됨(경계)', r.status === 200, s(r));
    await rejects('TC-07-08e', '사용자 그룹 빈 값 → 400, DB 무변경', admin, '/api/users/save', { updated: [{ userId: u1, userNm: 'x', grpCd: '' }], deleted: [] });
    await rejects('TC-07-08f', '사용자 그룹 없는 코드 → 4xx, DB 무변경', admin, '/api/users/save', { updated: [{ userId: u1, userNm: 'x', grpCd: 'NO_SUCH' }], deleted: [] }, [400, 409, 422]);
    await rejects('TC-07-09b', '본인 계정 삭제 API → 400, DB 무변경', admin, '/api/users/save', { updated: [], deleted: [{ userId: adminId }] });
    await rejects('TC-07-10b', '본인 그룹 변경 API(ADMIN_GRP→DEFAULT) → 400, DB 무변경', admin, '/api/users/save', { updated: [{ userId: adminId, userNm: '홍길동', grpCd: 'DEFAULT' }], deleted: [] });
    r = await api(admin, 'POST', '/api/users/save', { updated: [{ userId: adminId, userNm: '홍길동2', grpCd: 'ADMIN_GRP' }], deleted: [] });
    R.check('TC-07-10c', '본인 이름만 변경(그룹 그대로) → 저장됨', r.status === 200 && psql(`SELECT user_nm FROM user_mst WHERE user_id=${adminId}`) === '홍길동2', s(r));
    await api(admin, 'POST', '/api/users/save', { updated: [{ userId: adminId, userNm: '홍길동', grpCd: 'ADMIN_GRP' }], deleted: [] });
    const cnt = psql('SELECT count(*) FROM user_mst');
    r = await api(admin, 'POST', '/api/users/save', { created: [{ loginId: 'newbyapi', email: 'new@test.com', userNm: '새', grpCd: 'DEFAULT' }], updated: [], deleted: [] });
    R.check('TC-07-07b', '사용자 저장 API에 created를 보내도 사용자가 생기지 않음(R-019 회원가입으로만)', psql('SELECT count(*) FROM user_mst') === cnt, s(r));
    await signup('삭제대상', 'deluser', 'password1');
    const d = uid('deluser');
    r = await api(admin, 'POST', '/api/users/save', { updated: [], deleted: [{ userId: d }] });
    R.check('TC-07-06b', '다른 사용자 삭제 API → DB에서 삭제', r.status === 200 && psql(`SELECT count(*) FROM user_mst WHERE user_id=${d}`) === '0', s(r));
    // 미사용 그룹으로 변경 시도 (실제 미사용 그룹 사용)
    await api(admin, 'POST', '/api/groups/save', { created: [G('OFF_GRP', '미사용그룹', 'USER', { useYn: false })], updated: [], deleted: [] });
    await rejects('TC-07-03c', '사용자 그룹을 미사용 그룹(OFF_GRP)으로 변경 API → 400, DB 무변경 (SCR-004, D-031 ④)', admin, '/api/users/save', { updated: [{ userId: u1, userNm: 'x', grpCd: 'OFF_GRP' }], deleted: [] });
  }

  // ---------------- TS-08 코드 관리 (API) ----------------
  {
    let r = await api(admin, 'GET', '/api/codes');
    R.check('TC-08-01b', '코드 조회: 정렬순서 순 USER_STATUS, ORDER_STATUS, PAY_METHOD, REGION, SYS_CONFIG(정렬 5, D-032)', r.json.items.map((i) => i.cd).join() === 'USER_STATUS,ORDER_STATUS,PAY_METHOD,REGION,SYS_CONFIG', r.json.items.map((i) => i.cd));
    r = await api(admin, 'GET', '/api/codes?keyword=' + encodeURIComponent('결제'));
    const r2 = await api(admin, 'GET', '/api/codes?keyword=REG');
    R.check('TC-08-11', '코드 검색: 코드명(결제)·코드(REG) 부분 일치', r.json.items.map((i) => i.cd).join() === 'PAY_METHOD' && r2.json.items.map((i) => i.cd).join() === 'REGION', [r.json.items.map((i) => i.cd), r2.json.items.map((i) => i.cd)]);
    r = await api(admin, 'POST', '/api/codes/save', { created: [CD('T_CODE', '테스트코드', { sortOrd: 5, rmk: '비고' })], updated: [], deleted: [] });
    R.check('TC-08-04a', '코드 추가 API → DB 생성', r.status === 200 && psql("SELECT cd_nm||'/'||sort_ord||'/'||use_yn||'/'||rmk FROM cd_mst WHERE cd='T_CODE'") === '테스트코드/5/true/비고', s(r));
    r = await api(admin, 'POST', '/api/codes/save', { created: [], updated: [CD('T_CODE', '테스트코드2', { sortOrd: 6, useYn: false, rmk: '' })], deleted: [] });
    R.check('TC-08-04b', '코드 수정 API → DB 반영', r.status === 200 && psql("SELECT cd_nm||'/'||sort_ord||'/'||use_yn FROM cd_mst WHERE cd='T_CODE'") === '테스트코드2/6/false', s(r));
    r = await api(admin, 'POST', '/api/codes/T_CODE/details/save', { created: [DT('D1', '상세1'), DT('D2', '상세2')], updated: [], deleted: [] });
    R.check('TC-08-05a', '상세코드 추가 API → DB 생성', r.status === 200 && psql("SELECT count(*) FROM cd_dtl WHERE cd='T_CODE'") === '2', s(r));
    r = await api(admin, 'POST', '/api/codes/T_CODE/details/save', { created: [], updated: [DT('D1', '상세1수정', { sortOrd: 1 })], deleted: [{ cd: 'T_CODE', dtlCd: 'D2' }] });
    R.check('TC-08-05b', '상세코드 수정·삭제 API → DB 반영', r.status === 200 && psql("SELECT string_agg(dtl_cd||':'||dtl_cd_nm, ',') FROM cd_dtl WHERE cd='T_CODE'") === 'D1:상세1수정', s(r));
    await rejects('TC-08-07a', '상세코드 같은 코드 안 중복(D1) → 400, DB 무변경', admin, '/api/codes/T_CODE/details/save', { created: [DT('D1', '중복')], updated: [], deleted: [] });
    await rejects('TC-08-07b', '상세코드 신규 2건끼리 중복 → 400, DB 무변경', admin, '/api/codes/T_CODE/details/save', { created: [DT('D9', 'a'), DT('D9', 'b')], updated: [], deleted: [] });
    r = await api(admin, 'POST', '/api/codes/REGION/details/save', { created: [DT('D1', '다른 코드의 같은 상세코드')], updated: [], deleted: [] });
    R.check('TC-08-07c', '다른 코드에는 같은 상세코드(D1) 가능', r.status === 200, s(r));
    await api(admin, 'POST', '/api/codes/REGION/details/save', { created: [], updated: [], deleted: [{ cd: 'REGION', dtlCd: 'D1' }] });
    await rejects('TC-08-08b', '상세코드가 있는 코드 삭제 API → 400, DB 무변경', admin, '/api/codes/save', { created: [], updated: [], deleted: [{ cd: 'T_CODE' }] }, [400, 409]);
    await rejects('TC-08-06a', '코드 필수(빈 코드) → 400, DB 무변경', admin, '/api/codes/save', { created: [CD('', '이름')], updated: [], deleted: [] });
    await rejects('TC-08-06b', '코드 51자 → 400, DB 무변경', admin, '/api/codes/save', { created: [CD('C'.repeat(51), '이름')], updated: [], deleted: [] });
    r = await api(admin, 'POST', '/api/codes/save', { created: [CD('C'.repeat(50), '이름')], updated: [], deleted: [] });
    R.check('TC-08-06c', '코드 50자 → 저장(경계)', r.status === 200, s(r));
    await api(admin, 'POST', '/api/codes/save', { created: [], updated: [], deleted: [{ cd: 'C'.repeat(50) }] });
    await rejects('TC-08-06d', '코드 중복(기존 REGION) → 400, DB 무변경', admin, '/api/codes/save', { created: [CD('REGION', '중복')], updated: [], deleted: [] }, [400, 409]);
    await rejects('TC-08-06e', '코드명 빈 값 → 400, DB 무변경', admin, '/api/codes/save', { created: [CD('NEWC', '')], updated: [], deleted: [] });
    await rejects('TC-08-06f', '코드명 101자 → 400, DB 무변경', admin, '/api/codes/save', { created: [CD('NEWC', 'n'.repeat(101))], updated: [], deleted: [] });
    await rejects('TC-08-06g', '비고 501자 → 400, DB 무변경', admin, '/api/codes/save', { created: [CD('NEWC', 'n', { rmk: 'r'.repeat(501) })], updated: [], deleted: [] });
    await rejects('TC-08-06h', '정렬순서 숫자 아님("abc") → 400, DB 무변경', admin, '/api/codes/save', { created: [CD('NEWC', 'n', { sortOrd: 'abc' })], updated: [], deleted: [] });
    await rejects('TC-08-06i', '상세코드명 빈 값 → 400, DB 무변경', admin, '/api/codes/T_CODE/details/save', { created: [DT('D5', '')], updated: [], deleted: [] });
    await rejects('TC-08-06j', '없는 코드(NO_CODE) 아래 상세코드 추가 → 4xx, DB 무변경', admin, '/api/codes/NO_CODE/details/save', { created: [DT('D5', 'x')], updated: [], deleted: [] }, [400, 404, 409]);
    // 정리
    await api(admin, 'POST', '/api/codes/T_CODE/details/save', { created: [], updated: [], deleted: [{ cd: 'T_CODE', dtlCd: 'D1' }] });
    r = await api(admin, 'POST', '/api/codes/save', { created: [], updated: [], deleted: [{ cd: 'T_CODE' }] });
    R.check('TC-08-04c', '상세코드 없는 코드 삭제 API → DB 삭제', r.status === 200 && psql("SELECT count(*) FROM cd_mst WHERE cd='T_CODE'") === '0', s(r));
  }

  // ---------------- TS-09 그룹 관리 (API) ----------------
  {
    let r = await api(admin, 'POST', '/api/groups/save', { created: [G('T_GRP', '테스트그룹', 'USER', { sortOrd: 3, rmk: 'r' })], updated: [], deleted: [] });
    R.check('TC-09-01a', '그룹 추가 API → DB 생성', r.status === 200 && psql("SELECT grp_nm||'/'||role_cd||'/'||sort_ord FROM user_grp WHERE grp_cd='T_GRP'") === '테스트그룹/USER/3', s(r));
    r = await api(admin, 'POST', '/api/groups/save', { created: [], updated: [G('T_GRP', '테스트그룹2', 'RO_ROLE', { sortOrd: 4 })], deleted: [] });
    R.check('TC-09-01b', '그룹 수정 API → DB 반영', r.status === 200 && psql("SELECT grp_nm||'/'||role_cd FROM user_grp WHERE grp_cd='T_GRP'") === '테스트그룹2/RO_ROLE', s(r));
    await rejects('TC-09-02a', '그룹코드 빈 값 → 400, DB 무변경', admin, '/api/groups/save', { created: [G('', 'x', 'USER')], updated: [], deleted: [] });
    await rejects('TC-09-02b', '그룹코드 중복(DEFAULT) → 400, DB 무변경', admin, '/api/groups/save', { created: [G('DEFAULT', 'x', 'USER')], updated: [], deleted: [] }, [400, 409]);
    await rejects('TC-09-02c', '그룹코드 51자 → 400, DB 무변경', admin, '/api/groups/save', { created: [G('G'.repeat(51), 'x', 'USER')], updated: [], deleted: [] });
    await rejects('TC-09-02d', '그룹명 빈 값 → 400, DB 무변경', admin, '/api/groups/save', { created: [G('NG1', '', 'USER')], updated: [], deleted: [] });
    await rejects('TC-09-02e', '롤 빈 값 → 400, DB 무변경', admin, '/api/groups/save', { created: [G('NG1', 'x', '')], updated: [], deleted: [] });
    await rejects('TC-09-02f', '없는 롤 → 4xx, DB 무변경', admin, '/api/groups/save', { created: [G('NG1', 'x', 'NO_ROLE')], updated: [], deleted: [] }, [400, 409, 422]);
    await api(admin, 'POST', '/api/roles/save', { created: [RL('OFF_ROLE', '미사용롤', 1, { useYn: false })], updated: [], deleted: [] });
    await rejects('TC-09-03b', '미사용 롤(OFF_ROLE)을 그룹에 지정 API → 400, DB 무변경 (SCR-006, D-031 ④)', admin, '/api/groups/save', { created: [G('NG1', 'x', 'OFF_ROLE')], updated: [], deleted: [] });

    // 화면 권한
    r = await api(admin, 'GET', '/api/groups/T_GRP/menus');
    R.check('TC-09-06a', '새 그룹 화면 권한: 사용 소메뉴 5개 모두, 정렬순(대→소), 모두 false', r.status === 200 && r.json.items.map((i) => i.menuUrl).join() === '/users,/groups,/roles,/menus,/codes' && r.json.items.every((i) => !i.readYn && !i.saveYn), r.json.items?.map((i) => i.menuUrl));
    await rejects('TC-09-05', '화면 권한 저장 save=true read=false → 거절, DB 무변경 (저장은 조회가 있어야 함)', admin, '/api/groups/T_GRP/menus/save', { updated: [{ menuCd: 'SYS', menuDtlCd: 'USER', readYn: false, saveYn: true }] });
    r = await perm(admin, 'T_GRP', [['SYS', 'USER', true, true], ['BASE', 'CODE', true, false]]);
    R.check('TC-09-04b', '화면 권한 저장 API → menu_user_role 반영', r.status === 200 && psql("SELECT string_agg(menu_dtl_cd||':'||read_yn||save_yn, ',' ORDER BY menu_dtl_cd) FROM menu_user_role WHERE grp_cd='T_GRP' AND read_yn") === 'CODE:truefalse,USER:truetrue', s(r));
    // 표시 범위: 소메뉴 미사용 / 대메뉴 미사용
    await api(admin, 'POST', '/api/menus/SYS/details/save', { created: [], updated: [MD('SYS', 'ROLE', '롤 관리', '/roles', { sortOrd: 3, useYn: false })], deleted: [] });
    await api(admin, 'POST', '/api/menus/save', { created: [], updated: [MM('BASE', '기준정보', { sortOrd: 2, useYn: false })], deleted: [] });
    r = await api(admin, 'GET', '/api/groups/T_GRP/menus');
    R.check('TC-09-06b', '표시 범위: 미사용 소메뉴(롤)·미사용 대메뉴(기준정보) 아래 화면은 빠짐', r.json.items.map((i) => i.menuUrl).join() === '/users,/groups,/menus', r.json.items.map((i) => i.menuUrl));
    await api(admin, 'POST', '/api/menus/SYS/details/save', { created: [], updated: [MD('SYS', 'ROLE', '롤 관리', '/roles', { sortOrd: 3 })], deleted: [] });
    await api(admin, 'POST', '/api/menus/save', { created: [], updated: [MM('BASE', '기준정보', { sortOrd: 2 })], deleted: [] });
    // 정렬: BASE 정렬 0 → 먼저
    await api(admin, 'POST', '/api/menus/save', { created: [], updated: [MM('BASE', '기준정보', { sortOrd: 0 })], deleted: [] });
    r = await api(admin, 'GET', '/api/groups/T_GRP/menus');
    R.check('TC-09-06c', '표시 순서: 대메뉴 정렬순서 변경(BASE=0) → 코드 관리가 먼저', r.json.items[0]?.menuUrl === '/codes', r.json.items.map((i) => i.menuUrl));
    await api(admin, 'POST', '/api/menus/save', { created: [], updated: [MM('BASE', '기준정보', { sortOrd: 2 })], deleted: [] });

    // 삭제 제한
    await rejects('TC-09-09a', '사용자 있는 그룹(RO_GRP) 삭제 API → 400, DB 무변경', admin, '/api/groups/save', { created: [], updated: [], deleted: [{ grpCd: 'RO_GRP' }] }, [400, 409]);
    // DEFAULT를 빈 그룹으로 만들기: DEFAULT 사용자 이동
    for (const id of psql("SELECT user_id FROM user_mst WHERE grp_cd='DEFAULT'").split('\n').filter(Boolean)) {
      await api(admin, 'POST', '/api/users/save', { updated: [{ userId: Number(id), userNm: 'mv', grpCd: 'T_GRP' }], deleted: [] });
    }
    R.check('TC-09-09b0', '준비: DEFAULT 소속 사용자 0명', psql("SELECT count(*) FROM user_mst WHERE grp_cd='DEFAULT'") === '0');
    await rejects('TC-09-09b', '기본 그룹(DEFAULT, 사용자 없음) 삭제 API → 400, DB 무변경', admin, '/api/groups/save', { created: [], updated: [], deleted: [{ grpCd: 'DEFAULT' }] }, [400, 409]);
    // 그룹 삭제 시 권한 삭제
    await api(admin, 'POST', '/api/groups/save', { created: [G('DEL_GRP', '삭제그룹', 'USER')], updated: [], deleted: [] });
    await perm(admin, 'DEL_GRP', [['BASE', 'CODE', true, true]]);
    const pc = psql("SELECT count(*) FROM menu_user_role WHERE grp_cd='DEL_GRP'");
    r = await api(admin, 'POST', '/api/groups/save', { created: [], updated: [], deleted: [{ grpCd: 'DEL_GRP' }] });
    R.check('TC-09-10', '그룹 삭제 → 그 그룹 화면 권한도 삭제', pc === '1' && r.status === 200 && psql("SELECT count(*) FROM user_grp WHERE grp_cd='DEL_GRP'") === '0' && psql("SELECT count(*) FROM menu_user_role WHERE grp_cd='DEL_GRP'") === '0', s(r));
    // 본인 보호 (admin: ADMIN_GRP)
    await rejects('TC-09-11a', '본인 그룹 삭제 API → 400, DB 무변경', admin, '/api/groups/save', { created: [], updated: [], deleted: [{ grpCd: 'ADMIN_GRP' }] }, [400, 409]);
    await rejects('TC-09-11b', '본인 그룹 롤 변경 API(ADMIN→SUPER2) → 400, DB 무변경', admin, '/api/groups/save', { created: [], updated: [G('ADMIN_GRP', '관리자 그룹', 'SUPER2', { sortOrd: 1 })], deleted: [] });
    await rejects('TC-09-11c', '본인 그룹 미사용 API → 400, DB 무변경', admin, '/api/groups/save', { created: [], updated: [G('ADMIN_GRP', '관리자 그룹', 'ADMIN', { sortOrd: 1, useYn: false })], deleted: [] });
    r = await api(admin, 'POST', '/api/groups/save', { created: [], updated: [G('ADMIN_GRP', '관리자 그룹X', 'ADMIN', { sortOrd: 1 })], deleted: [] });
    R.check('TC-09-11d', '본인 그룹 이름 변경(롤·사용 그대로) → 저장됨', r.status === 200 && psql("SELECT grp_nm FROM user_grp WHERE grp_cd='ADMIN_GRP'") === '관리자 그룹X', s(r));
    await api(admin, 'POST', '/api/groups/save', { created: [], updated: [G('ADMIN_GRP', '관리자 그룹', 'ADMIN', { sortOrd: 1 })], deleted: [] });
    // 본인 그룹의 그룹 관리 저장 권한 끄기 (MGR_GRP: USER 롤, 그룹 관리 조회·저장)
    await api(admin, 'POST', '/api/groups/save', { created: [G('MGR_GRP', '그룹관리자', 'USER')], updated: [], deleted: [] });
    await perm(admin, 'MGR_GRP', [['SYS', 'GRP', true, true]]);
    await signup('그룹관리자', 'mgruser', 'password1');
    await api(admin, 'POST', '/api/users/save', { updated: [{ userId: uid('mgruser'), userNm: '그룹관리자', grpCd: 'MGR_GRP' }], deleted: [] });
    const mgr = await login('mgruser', 'password1');
    await rejects('TC-09-12a', '본인 그룹의 그룹 관리 저장 권한 끄기 API → 400, DB 무변경', mgr, '/api/groups/MGR_GRP/menus/save', { updated: [{ menuCd: 'SYS', menuDtlCd: 'GRP', readYn: true, saveYn: false }] });
    await rejects('TC-09-12b', '본인 그룹의 그룹 관리 조회 끄기(저장도 꺼짐) API → 400, DB 무변경', mgr, '/api/groups/MGR_GRP/menus/save', { updated: [{ menuCd: 'SYS', menuDtlCd: 'GRP', readYn: false, saveYn: false }] });
    r = await api(mgr, 'POST', '/api/groups/MGR_GRP/menus/save', { updated: [{ menuCd: 'BASE', menuDtlCd: 'CODE', readYn: true, saveYn: false }] });
    R.check('TC-09-12c', '본인 그룹의 다른 화면 권한 변경 → 저장됨', r.status === 200, s(r));
    r = await api(admin, 'POST', '/api/groups/MGR_GRP/menus/save', { updated: [{ menuCd: 'SYS', menuDtlCd: 'GRP', readYn: true, saveYn: false }] });
    R.check('TC-09-12d', '다른 그룹(관리자가 MGR_GRP)의 그룹 관리 저장 끄기 → 저장됨(본인 그룹 아님)', r.status === 200 && psql("SELECT save_yn FROM menu_user_role WHERE grp_cd='MGR_GRP' AND menu_dtl_cd='GRP'") === 'f', s(r));
    // 최고 레벨 그룹 권한 저장 API
    await rejects('TC-09-07b', '최고 레벨 그룹(ADMIN_GRP) 화면 권한 저장 API → 400, DB 무변경 (SCR-006, D-031 ②)', admin, '/api/groups/ADMIN_GRP/menus/save', { updated: [{ menuCd: 'BASE', menuDtlCd: 'CODE', readYn: true, saveYn: true }] });
    r = await api(admin, 'POST', '/api/groups/save', { created: [], updated: [], deleted: [{ grpCd: 'T_GRP' }] });
    // T_GRP에는 사용자 있음 → 실패해야 정상
    R.check('TC-09-09c', '사용자 있는 그룹(T_GRP) 삭제 API → 400', r.status === 400, s(r));
  }

  // ---------------- TS-10 롤 관리 (API) ----------------
  {
    let r = await api(admin, 'POST', '/api/roles/save', { created: [RL('T_ROLE', '테스트롤', 5, { sortOrd: 3, rmk: 'x' })], updated: [], deleted: [] });
    R.check('TC-10-01a', '롤 추가 API → DB 생성', r.status === 200 && psql("SELECT role_nm||'/'||role_lvl FROM role_mst WHERE role_cd='T_ROLE'") === '테스트롤/5', s(r));
    r = await api(admin, 'POST', '/api/roles/save', { created: [], updated: [RL('T_ROLE', '테스트롤2', 7)], deleted: [] });
    R.check('TC-10-01b', '롤 수정 API → DB 반영', r.status === 200 && psql("SELECT role_nm||'/'||role_lvl FROM role_mst WHERE role_cd='T_ROLE'") === '테스트롤2/7', s(r));
    for (const [k, v] of [['0', 0], ['10', 10], ['1.5', 1.5], ['"a"', 'a'], ['빈 값', ''], ['null', null], ['-1', -1]]) {
      await rejects('TC-10-02-' + k, `롤 레벨 ${k} → 400, DB 무변경`, admin, '/api/roles/save', { created: [RL('LV_X', 'x', v)], updated: [], deleted: [] });
    }
    for (const v of [1, 9]) {
      r = await api(admin, 'POST', '/api/roles/save', { created: [RL('LV_' + v, 'x', v)], updated: [], deleted: [] });
      R.check('TC-10-02-ok' + v, `롤 레벨 ${v} → 저장(경계)`, r.status === 200, s(r));
      await api(admin, 'POST', '/api/roles/save', { created: [], updated: [], deleted: [{ roleCd: 'LV_' + v }] });
    }
    await rejects('TC-10-03a', '롤코드 빈 값 → 400, DB 무변경', admin, '/api/roles/save', { created: [RL('', 'x', 1)], updated: [], deleted: [] });
    await rejects('TC-10-03b', '롤코드 중복(USER) → 400, DB 무변경', admin, '/api/roles/save', { created: [RL('USER', 'x', 1)], updated: [], deleted: [] }, [400, 409]);
    await rejects('TC-10-03c', '롤코드 51자 → 400, DB 무변경', admin, '/api/roles/save', { created: [RL('R'.repeat(51), 'x', 1)], updated: [], deleted: [] });
    await rejects('TC-10-03d', '롤명 빈 값 → 400, DB 무변경', admin, '/api/roles/save', { created: [RL('NR', '', 1)], updated: [], deleted: [] });
    await rejects('TC-10-03e', '롤명 101자 → 400, DB 무변경', admin, '/api/roles/save', { created: [RL('NR', 'n'.repeat(101), 1)], updated: [], deleted: [] });
    await rejects('TC-10-04a', '그룹이 쓰는 롤(USER) 삭제 → 400, DB 무변경', admin, '/api/roles/save', { created: [], updated: [], deleted: [{ roleCd: 'USER' }] }, [400, 409]);
    await rejects('TC-10-04b', '그룹이 쓰는 롤(RO_ROLE, 본인 롤 아님) 삭제 → 400, DB 무변경', admin, '/api/roles/save', { created: [], updated: [], deleted: [{ roleCd: 'RO_ROLE' }] }, [400, 409]);
    r = await api(admin, 'POST', '/api/roles/save', { created: [], updated: [], deleted: [{ roleCd: 'T_ROLE' }] });
    R.check('TC-10-01c', '쓰지 않는 롤 삭제 API → DB 삭제', r.status === 200 && psql("SELECT count(*) FROM role_mst WHERE role_cd='T_ROLE'") === '0', s(r));
    await rejects('TC-10-05a', '본인 롤(ADMIN) 삭제 → 400, DB 무변경', admin, '/api/roles/save', { created: [], updated: [], deleted: [{ roleCd: 'ADMIN' }] }, [400, 409]);
    await rejects('TC-10-05b', '본인 롤(ADMIN) 레벨 변경 9→8 → 400, DB 무변경', admin, '/api/roles/save', { created: [], updated: [RL('ADMIN', '관리자', 8, { sortOrd: 1 })], deleted: [] });
    await rejects('TC-10-05c', '본인 롤(ADMIN) 미사용 → 400, DB 무변경', admin, '/api/roles/save', { created: [], updated: [RL('ADMIN', '관리자', 9, { sortOrd: 1, useYn: false })], deleted: [] });
    r = await api(admin, 'POST', '/api/roles/save', { created: [], updated: [RL('ADMIN', '관리자X', 9, { sortOrd: 1 })], deleted: [] });
    R.check('TC-10-05d', '본인 롤 이름 변경(레벨·사용 그대로) → 저장됨', r.status === 200 && psql("SELECT role_nm FROM role_mst WHERE role_cd='ADMIN'") === '관리자X', s(r));
    await api(admin, 'POST', '/api/roles/save', { created: [], updated: [RL('ADMIN', '관리자', 9, { sortOrd: 1 })], deleted: [] });
    // 다른 사람 롤(USER) 레벨 변경은 가능
    r = await api(admin, 'POST', '/api/roles/save', { created: [], updated: [RL('USER', '일반', 2, { sortOrd: 2 })], deleted: [] });
    R.check('TC-10-05e', '본인 롤이 아닌 롤(USER) 레벨 변경 → 저장됨', r.status === 200 && psql("SELECT role_lvl FROM role_mst WHERE role_cd='USER'") === '2', s(r));
    await api(admin, 'POST', '/api/roles/save', { created: [], updated: [RL('USER', '일반', 1, { sortOrd: 2 })], deleted: [] });
  }

  // ---------------- TS-11 메뉴 관리 (API) ----------------
  {
    let r = await api(admin, 'POST', '/api/menus/save', { created: [MM('T_MENU', '테스트대메뉴', { sortOrd: 3 })], updated: [], deleted: [] });
    R.check('TC-11-01a', '대메뉴 추가 API → DB 생성', r.status === 200 && psql("SELECT menu_nm FROM menu_mst WHERE menu_cd='T_MENU'") === '테스트대메뉴', s(r));
    r = await api(admin, 'POST', '/api/menus/T_MENU/details/save', { created: [MD('T_MENU', 'T1', '테스트화면', '/t-screen', { sortOrd: 1 })], updated: [], deleted: [] });
    R.check('TC-11-01b', '소메뉴 추가 API → DB 생성', r.status === 200 && psql("SELECT menu_url FROM menu_dtl WHERE menu_cd='T_MENU' AND menu_dtl_cd='T1'") === '/t-screen', s(r));
    r = await api(admin, 'POST', '/api/menus/T_MENU/details/save', { created: [], updated: [MD('T_MENU', 'T1', '테스트화면2', '/t-screen2', { sortOrd: 2 })], deleted: [] });
    R.check('TC-11-01c', '소메뉴 수정 API → DB 반영', r.status === 200 && psql("SELECT menu_dtl_nm||menu_url FROM menu_dtl WHERE menu_dtl_cd='T1'") === '테스트화면2/t-screen2', s(r));
    r = await api(admin, 'POST', '/api/menus/save', { created: [], updated: [MM('T_MENU', '테스트대메뉴2', { sortOrd: 4 })], deleted: [] });
    R.check('TC-11-01d', '대메뉴 수정 API → DB 반영', r.status === 200 && psql("SELECT menu_nm||sort_ord FROM menu_mst WHERE menu_cd='T_MENU'") === '테스트대메뉴24', s(r));
    await rejects('TC-11-02a', '경로 빈 값 → 400, DB 무변경', admin, '/api/menus/T_MENU/details/save', { created: [MD('T_MENU', 'T2', 'x', '')], updated: [], deleted: [] });
    await rejects('TC-11-02b', '경로가 /로 시작하지 않음(abc) → 400, DB 무변경', admin, '/api/menus/T_MENU/details/save', { created: [MD('T_MENU', 'T2', 'x', 'abc')], updated: [], deleted: [] });
    await rejects('TC-11-02c', '경로 중복(다른 대메뉴의 /users) → 400, DB 무변경', admin, '/api/menus/T_MENU/details/save', { created: [MD('T_MENU', 'T2', 'x', '/users')], updated: [], deleted: [] }, [400, 409]);
    await rejects('TC-11-02d', '경로 201자 → 400, DB 무변경', admin, '/api/menus/T_MENU/details/save', { created: [MD('T_MENU', 'T2', 'x', '/' + 'p'.repeat(200))], updated: [], deleted: [] });
    await rejects('TC-11-02e', '신규 2건끼리 경로 중복 → 400, DB 무변경', admin, '/api/menus/T_MENU/details/save', { created: [MD('T_MENU', 'T2', 'x', '/dup'), MD('T_MENU', 'T3', 'y', '/dup')], updated: [], deleted: [] });
    await rejects('TC-11-03a', '소메뉴코드 같은 대메뉴 안 중복(T1) → 400, DB 무변경', admin, '/api/menus/T_MENU/details/save', { created: [MD('T_MENU', 'T1', 'x', '/t-x')], updated: [], deleted: [] }, [400, 409]);
    r = await api(admin, 'POST', '/api/menus/T_MENU/details/save', { created: [MD('T_MENU', 'USER', '같은코드', '/t-user')], updated: [], deleted: [] });
    R.check('TC-11-03b', '다른 대메뉴에 있는 소메뉴코드(USER) → 가능', r.status === 200, s(r));
    await rejects('TC-11-03c', '메뉴코드 중복(SYS) → 400, DB 무변경', admin, '/api/menus/save', { created: [MM('SYS', 'x')], updated: [], deleted: [] }, [400, 409]);
    await rejects('TC-11-03d', '대메뉴명 빈 값 → 400, DB 무변경', admin, '/api/menus/save', { created: [MM('NM1', '')], updated: [], deleted: [] });
    await rejects('TC-11-03e', '소메뉴명 101자 → 400, DB 무변경', admin, '/api/menus/T_MENU/details/save', { created: [MD('T_MENU', 'T4', 'n'.repeat(101), '/t4')], updated: [], deleted: [] });
    await rejects('TC-11-03f', '메뉴코드 51자 → 400, DB 무변경', admin, '/api/menus/save', { created: [MM('M'.repeat(51), 'x')], updated: [], deleted: [] });
    await rejects('TC-11-04', '소메뉴 있는 대메뉴 삭제 → 400, DB 무변경', admin, '/api/menus/save', { created: [], updated: [], deleted: [{ menuCd: 'T_MENU' }] }, [400, 409]);
    await perm(admin, 'RO_GRP', [['T_MENU', 'T1', true, false]]);
    const pc = psql("SELECT count(*) FROM menu_user_role WHERE menu_cd='T_MENU' AND menu_dtl_cd='T1'");
    r = await api(admin, 'POST', '/api/menus/T_MENU/details/save', { created: [], updated: [], deleted: [{ menuCd: 'T_MENU', menuDtlCd: 'T1' }, { menuCd: 'T_MENU', menuDtlCd: 'USER' }] });
    R.check('TC-11-05', '소메뉴 삭제 → 그 소메뉴 화면 권한도 삭제', pc === '1' && r.status === 200 && psql("SELECT count(*) FROM menu_user_role WHERE menu_cd='T_MENU'") === '0' && psql("SELECT count(*) FROM menu_dtl WHERE menu_cd='T_MENU'") === '0', s(r));
    r = await api(admin, 'POST', '/api/menus/save', { created: [], updated: [], deleted: [{ menuCd: 'T_MENU' }] });
    R.check('TC-11-01e', '소메뉴 없는 대메뉴 삭제 → DB 삭제', r.status === 200 && psql("SELECT count(*) FROM menu_mst WHERE menu_cd='T_MENU'") === '0', s(r));
    // 핵심 화면 보호
    for (const [cd, nm, url, ord] of [['GRP', '그룹 관리', '/groups', 2], ['MENU', '메뉴 관리', '/menus', 4]]) {
      await rejects(`TC-11-06-${cd}-del`, `핵심 소메뉴 ${url} 삭제 → 400, DB 무변경`, admin, '/api/menus/SYS/details/save', { created: [], updated: [], deleted: [{ menuCd: 'SYS', menuDtlCd: cd }] });
      await rejects(`TC-11-06-${cd}-url`, `핵심 소메뉴 ${url} 경로 변경 → 400, DB 무변경`, admin, '/api/menus/SYS/details/save', { created: [], updated: [MD('SYS', cd, nm, url + '2', { sortOrd: ord })], deleted: [] });
      await rejects(`TC-11-06-${cd}-use`, `핵심 소메뉴 ${url} 미사용 → 400, DB 무변경`, admin, '/api/menus/SYS/details/save', { created: [], updated: [MD('SYS', cd, nm, url, { sortOrd: ord, useYn: false })], deleted: [] });
      r = await api(admin, 'POST', '/api/menus/SYS/details/save', { created: [], updated: [MD('SYS', cd, nm + 'X', url, { sortOrd: ord + 10 })], deleted: [] });
      R.check(`TC-11-06-${cd}-name`, `핵심 소메뉴 ${url} 이름·정렬순서 변경 → 저장됨`, r.status === 200 && psql(`SELECT menu_dtl_nm||sort_ord FROM menu_dtl WHERE menu_dtl_cd='${cd}'`) === nm + 'X' + (ord + 10), s(r));
      await api(admin, 'POST', '/api/menus/SYS/details/save', { created: [], updated: [MD('SYS', cd, nm, url, { sortOrd: ord })], deleted: [] });
    }
    await rejects('TC-11-06-SYS-use', '핵심 소메뉴가 속한 대메뉴(SYS) 미사용 → 400, DB 무변경', admin, '/api/menus/save', { created: [], updated: [MM('SYS', '시스템 관리', { sortOrd: 1, useYn: false })], deleted: [] });
    r = await api(admin, 'POST', '/api/menus/save', { created: [], updated: [MM('SYS', '시스템 관리X', { sortOrd: 5 })], deleted: [] });
    R.check('TC-11-06-SYS-name', '대메뉴 SYS 이름·정렬순서 변경 → 저장됨', r.status === 200 && psql("SELECT menu_nm||sort_ord FROM menu_mst WHERE menu_cd='SYS'") === '시스템 관리X5', s(r));
    await api(admin, 'POST', '/api/menus/save', { created: [], updated: [MM('SYS', '시스템 관리', { sortOrd: 1 })], deleted: [] });
    // 핵심 소메뉴를 다른 대메뉴로 옮기는 경로 우회: 다른 대메뉴에 /groups2로? (경로 중복은 위에서 확인)
    r = await api(admin, 'POST', '/api/menus/SYS/details/save', { created: [], updated: [MD('SYS', 'USER', '사용자 관리', '/users', { sortOrd: 1, useYn: false })], deleted: [] });
    R.check('TC-11-06-USER-use', '핵심 아닌 소메뉴(/users) 미사용 → 저장됨', r.status === 200, s(r));
    await api(admin, 'POST', '/api/menus/SYS/details/save', { created: [], updated: [MD('SYS', 'USER', '사용자 관리', '/users', { sortOrd: 1 })], deleted: [] });
  }

  // ---------------- TS-12 공통 grid (API) ----------------
  {
    // 트랜잭션: 정상 1건 + 오류 1건
    await rejects('TC-12-05a', '코드 저장: 신규 정상 1건 + 신규 오류 1건(코드명 없음) → 400, 정상 건도 저장 안 됨', admin, '/api/codes/save', { created: [CD('TX_OK', '정상'), CD('TX_BAD', '')], updated: [], deleted: [] });
    await rejects('TC-12-05b', '코드 저장: 수정 정상 + 삭제 오류(상세 있는 REGION) → 400, 수정도 저장 안 됨', admin, '/api/codes/save', { created: [], updated: [CD('USER_STATUS', '사용자 상태X', { sortOrd: 1 })], deleted: [{ cd: 'REGION' }] }, [400, 409]);
    await rejects('TC-12-05c', '롤 저장: 신규 정상 + 본인 롤 레벨 변경 → 400, 신규 안 생김', admin, '/api/roles/save', { created: [RL('TX_R', 'x', 1)], updated: [RL('ADMIN', '관리자', 8, { sortOrd: 1 })], deleted: [] });
    await rejects('TC-12-05d', '그룹 저장: 신규 정상 + DEFAULT 삭제 → 400, 신규 안 생김', admin, '/api/groups/save', { created: [G('TX_G', 'x', 'USER')], updated: [], deleted: [{ grpCd: 'DEFAULT' }] }, [400, 409]);
    await rejects('TC-12-05e', '사용자 저장: 다른 사용자 이름 수정 + 본인 삭제 → 400, 수정도 저장 안 됨', admin, '/api/users/save', { updated: [{ userId: uid('rouser'), userNm: '바뀜', grpCd: 'RO_GRP' }], deleted: [{ userId: uid('admin') }] });
    const e = await api(admin, 'POST', '/api/codes/save', { created: [CD('TX_OK', '정상'), CD('TX_BAD', '')], updated: [], deleted: [] });
    R.check('TC-12-05f', '오류 응답에 오류 행 정보(errors: section/index) 포함', Array.isArray(e.json.errors) && e.json.errors.some((x) => x.section === 'created' && x.index === 1), e.json);
    // 수정일시
    const b = psql("SELECT reg_dt||'|'||upd_dt FROM cd_mst WHERE cd='PAY_METHOD'").split('|');
    await new Promise((z) => setTimeout(z, 1100));
    let r = await api(admin, 'POST', '/api/codes/save', { created: [], updated: [CD('PAY_METHOD', '결제 수단2', { sortOrd: 3 })], deleted: [] });
    const a = psql("SELECT reg_dt||'|'||upd_dt FROM cd_mst WHERE cd='PAY_METHOD'").split('|');
    R.check('TC-12-06a', '코드 수정 저장 → upd_dt 갱신, reg_dt 그대로', r.status === 200 && a[0] === b[0] && a[1] > b[1], [b, a]);
    for (const [id, t, w, path, body] of [
      ['TC-12-06b', 'cd_dtl', "cd='REGION' AND dtl_cd='SEOUL'", '/api/codes/REGION/details/save', { updated: [DT('SEOUL', '서울2', { sortOrd: 1 })] }],
      ['TC-12-06c', 'user_grp', "grp_cd='RO_GRP'", '/api/groups/save', { updated: [G('RO_GRP', '조회 전용 그룹2', 'RO_ROLE')] }],
      ['TC-12-06d', 'role_mst', "role_cd='RO_ROLE'", '/api/roles/save', { updated: [RL('RO_ROLE', '조회롤2', 2)] }],
      ['TC-12-06e', 'menu_mst', "menu_cd='BASE'", '/api/menus/save', { updated: [MM('BASE', '기준정보2', { sortOrd: 2 })] }],
      ['TC-12-06f', 'menu_dtl', "menu_dtl_cd='CODE'", '/api/menus/BASE/details/save', { updated: [MD('BASE', 'CODE', '코드 관리2', '/codes', { sortOrd: 1 })] }],
      ['TC-12-06g', 'menu_user_role', "grp_cd='RO_GRP' AND menu_dtl_cd='USER'", '/api/groups/RO_GRP/menus/save', { updated: [{ menuCd: 'SYS', menuDtlCd: 'USER', readYn: true, saveYn: true }] }],
    ]) {
      const b1 = psql(`SELECT reg_dt||'|'||upd_dt FROM ${t} WHERE ${w}`).split('|');
      await new Promise((z) => setTimeout(z, 1100));
      const rr = await api(admin, 'POST', path, { created: [], deleted: [], ...body });
      const a1 = psql(`SELECT reg_dt||'|'||upd_dt FROM ${t} WHERE ${w}`).split('|');
      R.check(id, `${t} 수정 저장 → upd_dt 갱신, reg_dt 그대로`, rr.status === 200 && a1[0] === b1[0] && a1[1] > b1[1], [s(rr), b1, a1]);
    }
  }

  R.save();
})().catch((e) => { console.error(e); R.save(); process.exit(1); });
