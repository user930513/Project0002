// T-012 API·DB 테스트 2차 신규: TS-14 아이디 로그인, TS-15 계정 잠금, TS-16 설정값, TS-17 변경 주기, TS-18 정수·콤보(서버)
// 기대값: 03_design/screen-design.md SCR-001·002·004·005·6장 7·8항, tech-design.md 3·5장, data-model.md, decision-log D-032~D-036
// 실행: node api2.test.js   (서버 http://localhost:3307, DB는 시작 시 reset.sh)
const { execFileSync } = require('child_process');
const path = require('path');
const { REPO, psql, reset, api, login, signup, tryLogin, sleep, uid, Recorder } = require('./lib');
const R = new Recorder('api2');
const snapAll = () => ['user_mst', 'role_mst', 'user_grp', 'menu_mst', 'menu_dtl', 'menu_user_role', 'cd_mst', 'cd_dtl'].map((t) => t + ':' + psql(`SELECT * FROM ${t} ORDER BY 1,2`)).join('\n');
const s = (r) => `${r.status} ${JSON.stringify(r.json).slice(0, 300)}`;
const FAIL_MSG = '아이디 또는 비밀번호가 올바르지 않습니다.';
const LOCK_MSG = '로그인 실패 횟수를 초과하여 계정이 잠겼습니다. 관리자에게 문의하세요.';
const SEARCH_MSG = '검색 조건 값이 목록에 없습니다. 다시 조회하세요.';
const PW = 'password1';
const st = (id) => psql(`SELECT login_fail_cnt||'|'||lock_yn||'|'||upd_dt FROM user_mst WHERE login_id='${id}'`);
const cnt = (id) => psql(`SELECT login_fail_cnt||'|'||lock_yn FROM user_mst WHERE login_id='${id}'`);
const G = (grpCd, grpNm, roleCd, o = {}) => ({ grpCd, grpNm, roleCd, sortOrd: 9, useYn: true, rmk: '', ...o });
const RL = (roleCd, roleNm, roleLvl, o = {}) => ({ roleCd, roleNm, roleLvl, sortOrd: 9, useYn: true, rmk: '', ...o });
const CD = (cd, cdNm, o = {}) => ({ cd, cdNm, sortOrd: 9, useYn: true, rmk: '', ...o });
const DT = (dtlCd, dtlCdNm, o = {}) => ({ dtlCd, dtlCdNm, cdVal: '', sortOrd: 9, useYn: true, rmk: '', ...o });
const MM = (menuCd, menuNm, o = {}) => ({ menuCd, menuNm, sortOrd: 9, useYn: true, ...o });
const MD = (menuCd, menuDtlCd, menuDtlNm, menuUrl, o = {}) => ({ menuCd, menuDtlCd, menuDtlNm, menuUrl, sortOrd: 9, useYn: true, ...o });
async function rejects(id, desc, cookie, p, body, codes = [400]) {
  const before = snapAll();
  const r = await api(cookie, 'POST', p, body);
  const after = snapAll();
  return R.check(id, desc, codes.includes(r.status) && before === after, `${s(r)} dbUnchanged=${before === after}`);
}
async function fails(id, n, pw = 'wrongpass') {
  const out = [];
  for (let k = 0; k < n; k++) out.push(await tryLogin(id, pw));
  return out;
}
async function newUser(id, nm = id) {
  const r = await signup(nm, id, PW);
  if (r.status !== 200 && r.status !== 201) throw new Error('signup ' + id + ' ' + s(r));
  return uid(id);
}

let admin;
// SYS_CONFIG 상세코드를 코드 관리 저장 API로 바꿈 (화면과 같은 경로)
async function cfg(dtlCd, cdVal, useYn = true) {
  const [nm, ord] = psql(`SELECT dtl_cd_nm||'|'||sort_ord FROM cd_dtl WHERE cd='SYS_CONFIG' AND dtl_cd='${dtlCd}'`).split('|');
  const r = await api(admin, 'POST', '/api/codes/SYS_CONFIG/details/save', { created: [], updated: [DT(dtlCd, nm, { cdVal, sortOrd: Number(ord), useYn })], deleted: [] });
  if (r.status !== 200) throw new Error('cfg ' + dtlCd + ' ' + s(r));
}
// 허용 횟수 확인: 새 사용자로 (limit-1)번 실패 → 안 잠김, limit번째 → 잠금 문구·잠김
async function lockAt(id) {
  await newUser(id);
  const rs = await fails(id, 7);
  const firstLock = rs.findIndex((x) => x.json?.message === LOCK_MSG) + 1;
  return { firstLock, state: cnt(id) };
}

(async () => {
  reset();
  admin = await login('admin', 'admin1234');

  // ================= TS-14 아이디 로그인·회원가입 (API) =================
  {
    let r = await signup('사자', 'abcd', PW);
    const r20 = await signup('이십자', 'a' + '1'.repeat(19), PW);
    R.check('TC-14-01a', '회원가입 아이디 4자(abcd)·20자(a+숫자19) → 성공 (R-017, SCR-002)', [200, 201].includes(r.status) && [200, 201].includes(r20.status) && psql("SELECT count(*) FROM user_mst WHERE login_id IN ('abcd','a1111111111111111111')") === '2', `${s(r)} / ${s(r20)}`);
    for (const [k, v] of [['3자', 'abc'], ['21자', 'a' + '1'.repeat(20)], ['숫자로 시작', '1abcd'], ['대문자 포함', 'Abcde'], ['밑줄', 'ab_cd'], ['가운데 공백', 'ab cd'], ['한글', '가나다라'], ['하이픈', 'ab-cd']]) {
      await rejects('TC-14-01b-' + k, `회원가입 아이디 ${k}(${v}) → 400, DB 무변경`, null, '/api/auth/signup', { loginId: v, name: 'x', email: '', password: PW, passwordConfirm: PW });
    }
    r = await signup('공백', '  spaced1  ', PW);
    R.check('TC-14-01c', '회원가입 아이디 앞뒤 공백("  spaced1  ") → 공백 제거해 spaced1로 가입 (SCR-002, D-034)', [200, 201].includes(r.status) && psql("SELECT count(*) FROM user_mst WHERE login_id='spaced1'") === '1', s(r));
    await rejects('TC-14-01d', '회원가입 아이디 대문자(ABCD, 기존 abcd와 소문자로는 같음) → 소문자로 바꾸지 않고 형식 오류 400, DB 무변경 (D-034)', null, '/api/auth/signup', { loginId: 'ABCD', name: 'x', email: '', password: PW, passwordConfirm: PW });
    await rejects('TC-14-02', '회원가입 아이디 중복(앞뒤 공백 " abcd ") → 거절, DB 무변경', null, '/api/auth/signup', { loginId: ' abcd ', name: 'x', email: '', password: PW, passwordConfirm: PW }, [400, 409]);

    const e1 = await signup('메일없음1', 'nomail1', PW, '');
    const e2 = await signup('메일없음2', 'nomail2', PW, '');
    R.check('TC-14-03', '이메일 비워 가입 2명 → 둘 다 성공(이메일 선택, 빈 이메일끼리 중복 아님) (SCR-002, data-model email NULL 허용)', [200, 201].includes(e1.status) && [200, 201].includes(e2.status), `${s(e1)} / ${s(e2)} 저장값=${psql("SELECT coalesce(email,'(NULL)') FROM user_mst WHERE login_id IN ('nomail1','nomail2')").replace(/\n/g, ',')}`);
    R.check('TC-14-03b', '빈 이메일은 NULL로 저장(data-model: NULL 허용, 값이 있으면 UNIQUE)', psql("SELECT count(*) FROM user_mst WHERE login_id IN ('nomail1','nomail2') AND email IS NULL") === '2', psql("SELECT login_id||':'||coalesce(email,'(NULL)') FROM user_mst WHERE login_id IN ('nomail1','nomail2')"));
    r = await signup('메일있음', 'mailuser1', PW, 'Mail.User@Test.com');
    R.check('TC-14-04', '이메일 입력 가입 → 성공', [200, 201].includes(r.status) && psql("SELECT count(*) FROM user_mst WHERE login_id='mailuser1' AND lower(email)='mail.user@test.com'") === '1', s(r));
    await rejects('TC-14-05a', '이메일 중복(같은 값) → 거절, DB 무변경', null, '/api/auth/signup', { loginId: 'maildup1', name: 'x', email: 'Mail.User@Test.com', password: PW, passwordConfirm: PW }, [400, 409]);
    await rejects('TC-14-05b', '이메일 대소문자만 다른 중복(mail.user@test.com) → 거절, DB 무변경 (SCR-002, D-031 ③)', null, '/api/auth/signup', { loginId: 'maildup2', name: 'x', email: 'mail.user@test.com', password: PW, passwordConfirm: PW }, [400, 409]);
    await rejects('TC-14-05c', '이메일 형식 오류("a b@test.com", 공백 포함) → 400, DB 무변경', null, '/api/auth/signup', { loginId: 'mailbad1', name: 'x', email: 'a b@test.com', password: PW, passwordConfirm: PW });

    const li = await tryLogin('  ABCD  ', PW);
    R.check('TC-14-06', '로그인 아이디 대문자·앞뒤 공백("  ABCD  ") → 소문자·공백 제거로 찾아 로그인 성공 (SCR-001, D-033)', li.status === 200 && !!li.setCookie, s(li));
    const ck = li.setCookie.split(';')[0];
    const me = await api(ck, 'GET', '/api/auth/me');
    R.check('TC-14-07', '/api/auth/me: 아이디 abcd, 이름, 그룹, pwdChangeDue=false, pwdChgCycle=12 (기술 5장, D-036)', me.status === 200 && me.json.loginId === 'abcd' && me.json.userNm === '사자' && me.json.pwdChangeDue === false && me.json.pwdChgCycle === 12, me.json);
    R.check('TC-14-08', '가입 사용자: DEFAULT 그룹, 실패 0, 잠금 없음, pwd_chg_dt = 가입 시각 (R-024, 기술 3장)', psql("SELECT grp_cd||'|'||login_fail_cnt||'|'||lock_yn||'|'||(abs(extract(epoch from pwd_chg_dt-reg_dt))<5) FROM user_mst WHERE login_id='abcd'") === 'DEFAULT|0|false|true', psql("SELECT grp_cd, login_fail_cnt, lock_yn, pwd_chg_dt, reg_dt FROM user_mst WHERE login_id='abcd'"));
  }

  // ================= TS-15 계정 잠금 (API) =================
  {
    await newUser('lockuser1', '잠금1');
    const u0 = st('lockuser1').split('|');
    await sleep(1100);
    let r = await tryLogin('lockuser1', 'wrongpass');
    let a = st('lockuser1').split('|');
    R.check('TC-15-01', '틀린 비밀번호 1회 → 401 실패 문구, login_fail_cnt 1, 잠금 없음, upd_dt 그대로 (SCR-001, D-034, D-036)', r.status === 401 && r.json.message === FAIL_MSG && a[0] === '1' && a[1] === 'false' && a[2] === u0[2], [s(r), a]);
    const b = psql('SELECT * FROM user_mst ORDER BY 1');
    r = await tryLogin('nosuchuser', 'wrongpass');
    R.check('TC-15-02', '없는 아이디로 실패 → 401 같은 실패 문구, user_mst 변화 없음', r.status === 401 && r.json.message === FAIL_MSG && b === psql('SELECT * FROM user_mst ORDER BY 1'), s(r));
    r = await tryLogin(' LOCKUSER1 ', 'wrongpass');
    a = st('lockuser1').split('|');
    R.check('TC-15-03a', '대문자·공백 아이디(" LOCKUSER1 ")로 실패 → 같은 사용자 실패 횟수 2', a[0] === '2', a);
    await fails('lockuser1', 2);
    a = st('lockuser1').split('|');
    r = await tryLogin('lockuser1', PW);
    const a2 = st('lockuser1').split('|');
    R.check('TC-15-03', '연속 4회 실패(잠금 안 됨) 뒤 성공 → 200, 실패 횟수 0, upd_dt 그대로 (R-028, D-034)', a[0] === '4' && a[1] === 'false' && r.status === 200 && a2[0] === '0' && a2[1] === 'false' && a2[2] === u0[2], [a, s(r), a2]);

    const rs = await fails('lockuser1', 5);
    a = st('lockuser1').split('|');
    R.check('TC-15-04', '연속 5회 실패 → 1~4회는 실패 문구, 5회째(잠기는 순간)는 잠금 문구, 모두 401, lock_yn true·횟수 5, upd_dt 그대로 (SCR-001, D-034, D-036)', rs.slice(0, 4).every((x) => x.status === 401 && x.json.message === FAIL_MSG) && rs[4].status === 401 && rs[4].json.message === LOCK_MSG && a[0] === '5' && a[1] === 'true' && a[2] === u0[2], [rs.map((x) => x.status + ':' + x.json.message), a]);
    r = await tryLogin('lockuser1', PW);
    a = st('lockuser1').split('|');
    R.check('TC-15-05', '잠긴 계정 + 맞는 비밀번호 → 401 잠금 문구, 쿠키 없음, 횟수 5 그대로 (SCR-001, D-033)', r.status === 401 && r.json.message === LOCK_MSG && !r.setCookie && a[0] === '5' && a[1] === 'true', [s(r), a]);
    r = await tryLogin('lockuser1', 'wrongagain');
    const r2 = await tryLogin('LOCKUSER1', 'wrongagain');
    a = st('lockuser1').split('|');
    R.check('TC-15-06', '잠긴 계정 + 틀린 비밀번호(대문자 아이디 포함) → 401 잠금 문구, 횟수 그대로 5 (D-036, SCR-001)', r.status === 401 && r.json.message === LOCK_MSG && r2.json.message === LOCK_MSG && a[0] === '5', [s(r), s(r2), a]);

    // 로그인 유지 중 잠김
    await newUser('sessuser1', '세션1');
    const ck = await login('sessuser1', PW);
    const m0 = await api(ck, 'GET', '/api/auth/me');
    const c0 = await api(ck, 'GET', '/api/codes');
    await fails('sessuser1', 5);
    const m1 = await api(ck, 'GET', '/api/auth/me');
    const c1 = await api(ck, 'GET', '/api/codes');
    const sv = await api(ck, 'POST', '/api/codes/save', { created: [CD('SESS_X', 'x')], updated: [], deleted: [] });
    R.check('TC-15-07', '로그인 유지 중 다른 사람의 실패로 잠김 → 같은 쿠키의 다음 요청(me·조회·저장) 401, 저장 안 됨 (기술 3장)', m0.status === 200 && c0.status === 200 && m1.status === 401 && c1.status === 401 && sv.status === 401 && psql("SELECT count(*) FROM cd_mst WHERE cd='SESS_X'") === '0', `before me=${m0.status} codes=${c0.status} / after me=${m1.status} codes=${c1.status} save=${sv.status} set-cookie=${m1.setCookie}`);

    // 동시 요청
    await newUser('concuser1');
    const par = await Promise.all(Array.from({ length: 12 }, () => tryLogin('concuser1', 'wrongpass')));
    a = cnt('concuser1');
    const nf = par.filter((x) => x.json?.message === FAIL_MSG).length; const nl = par.filter((x) => x.json?.message === LOCK_MSG).length;
    R.check('TC-15-08a', '동시 실패 12건 → 횟수 정확히 5·잠김, 응답은 실패 문구 4건·잠금 문구 8건, 모두 401 (기술 3장 FOR UPDATE)', a === '5|true' && nf === 4 && nl === 8 && par.every((x) => x.status === 401), { a, nf, nl });
    await cfg('LOGIN_FAIL_LIMIT', '50');
    await newUser('concuser2');
    await Promise.all(Array.from({ length: 20 }, () => tryLogin('concuser2', 'wrongpass')));
    a = cnt('concuser2');
    await cfg('LOGIN_FAIL_LIMIT', '5');
    R.check('TC-15-08b', '허용 횟수 50에서 동시 실패 20건 → 횟수 정확히 20(빠짐 없음), 잠금 없음', a === '20|false', a);

    // 관리자 잠금 해제
    const lid = uid('lockuser1');
    const ub = st('lockuser1').split('|');
    await sleep(1100);
    r = await api(admin, 'POST', '/api/users/save', { updated: [{ userId: lid, userNm: '잠금1', grpCd: 'DEFAULT', lockYn: false }], deleted: [] });
    a = st('lockuser1').split('|');
    const lg = await tryLogin('lockuser1', PW);
    R.check('TC-15-09', '관리자 잠금 해제 저장(lockYn false) → 200, 잠금 풀림·실패 횟수 0·upd_dt 갱신, 이후 로그인 성공 (SCR-004, R-028, D-034)', r.status === 200 && a[0] === '0' && a[1] === 'false' && a[2] !== ub[2] && lg.status === 200, [s(r), a, lg.status]);
    await rejects('TC-15-10', '정상 계정을 잠그는 저장(lockYn true) → 400, DB 무변경 (SCR-004 관리자 잠금 없음, 기술 5장)', admin, '/api/users/save', { updated: [{ userId: lid, userNm: '잠금1', grpCd: 'DEFAULT', lockYn: true }], deleted: [] });
    await rejects('TC-15-10b', '잠금 값이 목록 밖("abc") → 400, DB 무변경 (R-031, 기술 5장)', admin, '/api/users/save', { updated: [{ userId: lid, userNm: '잠금1', grpCd: 'DEFAULT', lockYn: 'abc' }], deleted: [] });
    const sid = uid('sessuser1');
    r = await api(admin, 'POST', '/api/users/save', { updated: [{ userId: sid, userNm: '세션1수정', grpCd: 'DEFAULT' }], deleted: [] });
    a = psql(`SELECT user_nm||'|'||login_fail_cnt||'|'||lock_yn FROM user_mst WHERE user_id=${sid}`);
    R.check('TC-15-11', '잠긴 사용자의 이름만 수정 저장(lockYn 생략) → 200, 이름만 바뀌고 잠금·횟수 그대로 (D-036)', r.status === 200 && a === '세션1수정|5|true', [s(r), a]);
    r = await api(admin, 'POST', '/api/users/save', { updated: [{ userId: sid, userNm: '세션1', grpCd: 'DEFAULT', lockYn: true }], deleted: [] });
    R.check('TC-15-11b', '이미 잠긴 사용자에 lockYn true(그대로) 저장 → 잠금 유지(잠금 값 변화 없음)', psql(`SELECT lock_yn::text FROM user_mst WHERE user_id=${sid}`) === 'true', s(r));

    // unlock-user.sh
    const sh = path.join(REPO, '04_development/db/unlock-user.sh');
    const runSh = (args) => { try { const o = execFileSync(sh, args, { encoding: 'utf8', stdio: 'pipe' }); return { code: 0, out: o }; } catch (e) { return { code: e.status, out: String(e.stdout || '') + String(e.stderr || '') }; } };
    await newUser('scriptuser1');
    await fails('scriptuser1', 5);
    const sb = st('scriptuser1').split('|');
    await sleep(1100);
    let x = runSh(['scriptuser1']);
    a = st('scriptuser1').split('|');
    const lg2 = await tryLogin('scriptuser1', PW);
    R.check('TC-15-12a', 'unlock-user.sh scriptuser1 → 성공(종료 0), 잠금 풀림·횟수 0·upd_dt 갱신, 로그인 성공 (기술 3장, D-036)', sb[1] === 'true' && x.code === 0 && a[0] === '0' && a[1] === 'false' && a[2] !== sb[2] && lg2.status === 200, [sb, x, a, lg2.status]);
    const before = snapAll();
    x = runSh(['nosuchuser9']);
    R.check('TC-15-12b', 'unlock-user.sh 없는 아이디 → 실패(종료 코드 0 아님), DB 무변경', x.code !== 0 && before === snapAll(), x);
    x = runSh([]);
    R.check('TC-15-12c', 'unlock-user.sh 인자 없음 → 실패(종료 코드 0 아님), DB 무변경', x.code !== 0 && before === snapAll(), x);

    // 사용자 조회 잠금 검색 (D-036 lockYn)
    const ids = async (q) => { const rr = await api(admin, 'GET', '/api/users' + q); return rr.status === 200 ? rr.json.items.map((i) => i.loginId).sort().join() : rr.status + ' ' + JSON.stringify(rr.json); };
    const locked = psql("SELECT string_agg(login_id, ',' ORDER BY login_id) FROM user_mst WHERE lock_yn");
    const normal = psql("SELECT string_agg(login_id, ',' ORDER BY login_id) FROM user_mst WHERE NOT lock_yn");
    const all = psql("SELECT string_agg(login_id, ',' ORDER BY login_id) FROM user_mst");
    const qt = await ids('?lockYn=true'); const qf = await ids('?lockYn=false'); const qa = await ids('?lockYn=');
    R.check('TC-15-13', '사용자 조회 lockYn=true → 잠긴 사용자만, false → 정상만, 빈 값 → 전체 (SCR-004, D-036)', qt === locked && qf === normal && qa === all && locked.length > 0, { qt, locked, qf, qa });
    r = await api(admin, 'GET', '/api/users?lockYn=abc');
    R.check('TC-15-13b', `사용자 조회 lockYn=abc(목록 밖) → 400 "${SEARCH_MSG}" (D-036)`, r.status === 400 && r.json.message === SEARCH_MSG, s(r));
    const all2 = await api(admin, 'GET', '/api/users');
    R.check('TC-15-13c', '사용자 조회 API 항목에 잠금(lockYn)·실패횟수(loginFailCnt)·비밀번호변경일(pwdChgDt)·아이디(loginId) 포함 (SCR-004 컬럼)', all2.json.items.every((i) => 'lockYn' in i && 'loginFailCnt' in i && 'pwdChgDt' in i && 'loginId' in i), Object.keys(all2.json.items[0]));
  }

  // ================= TS-16 설정값 (API) =================
  {
    await cfg('LOGIN_FAIL_LIMIT', '3');
    let z = await lockAt('cfguser3');
    R.check('TC-16-01', 'LOGIN_FAIL_LIMIT=3 (코드 관리 저장) → 다음 요청부터 3회째 실패에서 잠금 (R-028, D-032)', z.firstLock === 3 && z.state === '3|true', z);
    for (const [k, v] of [['abc', 'abc'], ['0', '0'], ['-1', '-1'], ['1.5', '1.5'], ['빈 값', '']]) {
      await cfg('LOGIN_FAIL_LIMIT', v);
      z = await lockAt('cfgbad' + ['abc', '0', '-1', '1.5', ''].indexOf(v));
      R.check('TC-16-02-' + k, `LOGIN_FAIL_LIMIT="${v}"(1 이상의 정수 아님) → 기본값 5회째에 잠금 (data-model, D-034)`, z.firstLock === 5 && z.state === '5|true', z);
    }
    R.check('TC-16-06', '코드값을 비워 저장하면 NULL (D-036)', psql("SELECT coalesce(cd_val,'(NULL)') FROM cd_dtl WHERE cd='SYS_CONFIG' AND dtl_cd='LOGIN_FAIL_LIMIT'") === '(NULL)', psql("SELECT coalesce(cd_val,'(NULL)') FROM cd_dtl WHERE cd='SYS_CONFIG' AND dtl_cd='LOGIN_FAIL_LIMIT'"));
    await cfg('LOGIN_FAIL_LIMIT', '3', false);
    z = await lockAt('cfgoff1');
    R.check('TC-16-03', 'LOGIN_FAIL_LIMIT 상세코드 미사용(값 3) → 기본값 5 (D-034)', z.firstLock === 5, z);
    await cfg('LOGIN_FAIL_LIMIT', '3', true);
    let r = await api(admin, 'POST', '/api/codes/save', { created: [], updated: [CD('SYS_CONFIG', '시스템 설정', { sortOrd: 5, useYn: false })], deleted: [] });
    z = await lockAt('cfgoff2');
    R.check('TC-16-04', 'SYS_CONFIG 코드 자체 미사용(상세 값 3) → 기본값 5 (D-034)', r.status === 200 && z.firstLock === 5, [s(r), z]);
    r = await api(admin, 'POST', '/api/codes/save', { created: [], updated: [CD('SYS_CONFIG', '시스템 설정', { sortOrd: 5, useYn: true })], deleted: [] });
    z = await lockAt('cfgon2');
    R.check('TC-16-04b', 'SYS_CONFIG 다시 사용 → 값 3 다시 적용(3회째 잠금)', r.status === 200 && z.firstLock === 3, z);
    const nm = psql("SELECT dtl_cd_nm FROM cd_dtl WHERE cd='SYS_CONFIG' AND dtl_cd='LOGIN_FAIL_LIMIT'");
    r = await api(admin, 'POST', '/api/codes/SYS_CONFIG/details/save', { created: [], updated: [], deleted: [{ cd: 'SYS_CONFIG', dtlCd: 'LOGIN_FAIL_LIMIT' }] });
    z = await lockAt('cfgdel1');
    R.check('TC-16-05', 'LOGIN_FAIL_LIMIT 상세코드 삭제 → 기본값 5 (data-model, D-034)', r.status === 200 && psql("SELECT count(*) FROM cd_dtl WHERE dtl_cd='LOGIN_FAIL_LIMIT'") === '0' && z.firstLock === 5, [s(r), z]);
    r = await api(admin, 'POST', '/api/codes/SYS_CONFIG/details/save', { created: [DT('LOGIN_FAIL_LIMIT', nm, { cdVal: '5', sortOrd: 1 })], updated: [], deleted: [] });
    R.check('TC-16-05b', '삭제한 LOGIN_FAIL_LIMIT를 코드 관리에서 다시 추가(5) → 저장됨', r.status === 200 && psql("SELECT cd_val FROM cd_dtl WHERE dtl_cd='LOGIN_FAIL_LIMIT'") === '5', s(r));

    // 코드값 칸 (cd_val)
    await rejects('TC-16-07c', '코드값 101자 → 400, DB 무변경 (SCR-005 최대 100자)', admin, '/api/codes/REGION/details/save', { created: [DT('CV1', 'x', { cdVal: 'v'.repeat(101) })], updated: [], deleted: [] });
    r = await api(admin, 'POST', '/api/codes/REGION/details/save', { created: [DT('CV1', 'x', { cdVal: 'v'.repeat(100) })], updated: [], deleted: [] });
    const g = await api(admin, 'GET', '/api/codes/REGION/details');
    R.check('TC-16-07d', '코드값 100자 저장 → DB 반영, 상세코드 조회에 cdVal로 나옴 (SCR-005)', r.status === 200 && psql("SELECT length(cd_val) FROM cd_dtl WHERE cd='REGION' AND dtl_cd='CV1'") === '100' && g.json.items.find((i) => i.dtlCd === 'CV1')?.cdVal === 'v'.repeat(100), s(r));
    await api(admin, 'POST', '/api/codes/REGION/details/save', { created: [], updated: [], deleted: [{ cd: 'REGION', dtlCd: 'CV1' }] });

    // PWD_CHG_CYCLE
    await newUser('cycuser1');
    const ck = await login('cycuser1', PW);
    const due = async (ago) => { psql(`UPDATE user_mst SET pwd_chg_dt = now() - interval '${ago}' WHERE login_id='cycuser1'`); const m = await api(ck, 'GET', '/api/auth/me'); return `${m.json.pwdChangeDue}/${m.json.pwdChgCycle}`; };
    const d = {};
    d.m13 = await due('13 months'); d.m11 = await due('11 months'); d.edge1 = await due('12 months 1 minute'); d.edge2 = await due('12 months -1 hour');
    R.check('TC-17-01', '변경 주기 기본 12: 13개월 전 → pwdChangeDue true, 11개월 전 → false, 경계 12개월+1분 → true, 12개월-1시간 → false, pwdChgCycle=12 (R-029, 기술 3장 "변경일+주기 ≤ 지금")', d.m13 === 'true/12' && d.m11 === 'false/12' && d.edge1 === 'true/12' && d.edge2 === 'false/12', d);
    await cfg('PWD_CHG_CYCLE', '3');
    const d3 = { m4: await due('4 months'), m2: await due('2 months') };
    R.check('TC-16-08', 'PWD_CHG_CYCLE=3 → 다음 요청부터 4개월 전 true·2개월 전 false, pwdChgCycle=3 (R-029, D-032)', d3.m4 === 'true/3' && d3.m2 === 'false/3', d3);
    const dbad = {};
    for (const v of ['x', '0', '2.5', '']) { await cfg('PWD_CHG_CYCLE', v); dbad[v || '빈 값'] = [await due('13 months'), await due('11 months')].join(','); }
    R.check('TC-16-09', 'PWD_CHG_CYCLE 잘못된 값(x·0·2.5·빈 값) → 기본값 12 (13개월 true, 11개월 false, pwdChgCycle 12) (D-034)', Object.values(dbad).every((v) => v === 'true/12,false/12'), dbad);
    await cfg('PWD_CHG_CYCLE', '3', false);
    const doff = [await due('4 months'), await due('13 months')].join(',');
    R.check('TC-16-10', 'PWD_CHG_CYCLE 상세코드 미사용(값 3) → 기본값 12 (D-034)', doff === 'false/12,true/12', doff);
    await cfg('PWD_CHG_CYCLE', '3', true);
    r = await api(admin, 'POST', '/api/codes/save', { created: [], updated: [CD('SYS_CONFIG', '시스템 설정', { sortOrd: 5, useYn: false })], deleted: [] });
    const dmst = [await due('4 months'), await due('13 months')].join(',');
    await api(admin, 'POST', '/api/codes/save', { created: [], updated: [CD('SYS_CONFIG', '시스템 설정', { sortOrd: 5, useYn: true })], deleted: [] });
    R.check('TC-16-10b', 'SYS_CONFIG 코드 자체 미사용(PWD_CHG_CYCLE 값 3) → 기본값 12 (D-034)', r.status === 200 && dmst === 'false/12,true/12', dmst);
    const [pnm, pord] = psql("SELECT dtl_cd_nm||'|'||sort_ord FROM cd_dtl WHERE cd='SYS_CONFIG' AND dtl_cd='PWD_CHG_CYCLE'").split('|');
    r = await api(admin, 'POST', '/api/codes/SYS_CONFIG/details/save', { created: [], updated: [], deleted: [{ cd: 'SYS_CONFIG', dtlCd: 'PWD_CHG_CYCLE' }] });
    const ddel = [await due('4 months'), await due('13 months')].join(',');
    const rc = await api(admin, 'POST', '/api/codes/SYS_CONFIG/details/save', { created: [DT('PWD_CHG_CYCLE', pnm, { cdVal: '12', sortOrd: Number(pord) })], updated: [], deleted: [] });
    R.check('TC-16-10c', 'PWD_CHG_CYCLE 상세코드 삭제 → 기본값 12, 다시 추가(12) 저장됨 (data-model, D-034)', r.status === 200 && ddel === 'false/12,true/12' && rc.status === 200 && psql("SELECT cd_val FROM cd_dtl WHERE dtl_cd='PWD_CHG_CYCLE'") === '12', [s(r), ddel, s(rc)]);
    await cfg('LOGIN_FAIL_LIMIT', '5', true);

    // ================= TS-17 변경 주기 (API) =================
    await due('13 months');
    const c = await api(ck, 'GET', '/api/codes');
    const lgx = await tryLogin('cycuser1', PW);
    R.check('TC-17-02', '변경 주기 지난 사용자 → 로그인 성공, 화면 API 계속 사용(조회 200) (R-029 안내만)', lgx.status === 200 && c.status === 200, `${lgx.status} ${c.status}`);
    r = await api(ck, 'POST', '/api/auth/password', { currentPassword: PW, newPassword: 'newpass123', newPasswordConfirm: 'newpass123' });
    const m = await api(ck, 'GET', '/api/auth/me');
    R.check('TC-17-03', '비밀번호 변경 → pwd_chg_dt = 지금, 같은 쿠키의 다음 /api/auth/me에서 pwdChangeDue false (SCR-003, R-029)', r.status === 200 && m.json.pwdChangeDue === false && psql("SELECT (abs(extract(epoch from now()-pwd_chg_dt))<10)::text FROM user_mst WHERE login_id='cycuser1'") === 'true', [s(r), m.json]);
    const b0 = psql("SELECT pwd_chg_dt FROM user_mst WHERE login_id='cycuser1'");
    await tryLogin('cycuser1', 'wrong'); await tryLogin('cycuser1', 'newpass123');
    R.check('TC-17-04', '로그인 실패·성공은 pwd_chg_dt를 바꾸지 않음', psql("SELECT pwd_chg_dt FROM user_mst WHERE login_id='cycuser1'") === b0);
  }

  // ================= TS-18 정수·콤보 (서버) =================
  {
    const bads = [['-1', -1], ['1.5', 1.5], ['10자리', 1000000000], ['문자', 'abc'], ['null', null]];
    for (const [k, v] of bads) {
      await rejects('TC-18-10-cd-' + k, `코드 정렬순서 ${k} → 400, DB 무변경 (R-030, 화면 설계 6장 7항)`, admin, '/api/codes/save', { created: [CD('SO_X', 'x', { sortOrd: v })], updated: [], deleted: [] });
    }
    let r = await api(admin, 'POST', '/api/codes/save', { created: [CD('SO_MAX', 'x', { sortOrd: 999999999 }), CD('SO_ZERO', 'x', { sortOrd: 0 })], updated: [], deleted: [] });
    R.check('TC-18-11', '정렬순서 0과 9자리(999999999) → 저장됨(경계)', r.status === 200 && psql("SELECT string_agg(sort_ord::text, ',' ORDER BY cd) FROM cd_mst WHERE cd IN ('SO_MAX','SO_ZERO')") === '999999999,0', s(r));
    await api(admin, 'POST', '/api/codes/save', { created: [], updated: [], deleted: [{ cd: 'SO_MAX' }, { cd: 'SO_ZERO' }] });
    for (const [id, p, body] of [
      ['dtl', '/api/codes/REGION/details/save', { created: [DT('SO_X', 'x', { sortOrd: -1 })] }],
      ['grp', '/api/groups/save', { created: [G('SO_X', 'x', 'USER', { sortOrd: -1 })] }],
      ['role', '/api/roles/save', { created: [RL('SO_X', 'x', 1, { sortOrd: 1.5 })] }],
      ['menu', '/api/menus/save', { created: [MM('SO_X', 'x', { sortOrd: -1 })] }],
      ['menudtl', '/api/menus/BASE/details/save', { created: [MD('BASE', 'SO_X', 'x', '/so-x', { sortOrd: 2.5 })] }],
    ]) await rejects('TC-18-10-' + id, `${id} 정렬순서 음수·소수 → 400, DB 무변경 (R-030)`, admin, p, { updated: [], deleted: [], ...body });
    for (const [id, p, body] of [
      ['cd', '/api/codes/save', { created: [CD('YN_X', 'x', { useYn: 'Y' })] }],
      ['dtl', '/api/codes/REGION/details/save', { created: [DT('YN_X', 'x', { useYn: 'Y' })] }],
      ['grp', '/api/groups/save', { created: [G('YN_X', 'x', 'USER', { useYn: 'Y' })] }],
      ['role', '/api/roles/save', { created: [RL('YN_X', 'x', 1, { useYn: 'N' })] }],
      ['menu', '/api/menus/save', { created: [MM('YN_X', 'x', { useYn: 1 })] }],
      ['menudtl', '/api/menus/BASE/details/save', { created: [MD('BASE', 'YN_X', 'x', '/yn-x', { useYn: '사용' })] }],
    ]) await rejects('TC-18-12-' + id, `${id} 사용여부 목록 밖 값(boolean 아님) → 400, DB 무변경 (R-031, 기술 5장)`, admin, p, { updated: [], deleted: [], ...body });
    // 검색 조건 콤보
    r = await api(admin, 'GET', '/api/users?grpCd=NO_SUCH');
    R.check('TC-18-13a', `사용자 조회 grpCd=없는 그룹 → 400 "${SEARCH_MSG}" (R-031, D-036)`, r.status === 400 && r.json.message === SEARCH_MSG, s(r));
    await api(admin, 'POST', '/api/groups/save', { created: [G('OFF_GRP', '미사용그룹', 'USER', { useYn: false })], updated: [], deleted: [] });
    await api(admin, 'POST', '/api/roles/save', { created: [RL('OFF_ROLE', '미사용롤', 1, { useYn: false })], updated: [], deleted: [] });
    r = await api(admin, 'GET', '/api/users?grpCd=OFF_GRP');
    R.check('TC-18-13b', '사용자 조회 grpCd=미사용 그룹 → 200(검색 목록에 미사용 그룹 포함, SCR-004)', r.status === 200 && r.json.items.length === 0, s(r));
    r = await api(admin, 'GET', '/api/groups?roleCd=NO_SUCH');
    R.check('TC-18-13c', `그룹 조회 roleCd=없는 롤 → 400 "${SEARCH_MSG}" (R-031, D-036)`, r.status === 400 && r.json.message === SEARCH_MSG, s(r));
    r = await api(admin, 'GET', '/api/groups?roleCd=OFF_ROLE');
    const r2 = await api(admin, 'GET', '/api/groups?roleCd=USER');
    const r3 = await api(admin, 'GET', '/api/groups?roleCd=');
    R.check('TC-18-13d', '그룹 조회 roleCd=미사용 롤 → 200(0건), USER → USER 롤 그룹만, 빈 값 → 전체 (SCR-006)', r.status === 200 && r.json.items.length === 0 && r2.status === 200 && r2.json.items.every((i) => i.roleCd === 'USER') && r2.json.items.length === Number(psql("SELECT count(*) FROM user_grp WHERE role_cd='USER'")) && r3.json.items.length === Number(psql('SELECT count(*) FROM user_grp')), [s(r), r2.json.items?.map((i) => i.grpCd), r3.json.items?.length]);
  }

  R.save();
})().catch((e) => { console.error(e); R.save(); process.exit(1); });
