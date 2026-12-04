// T-012 TS-19 이메일 구조 DB → 아이디 로그인 구조 이전 (setup.sh)
// 기대값: 03_design/data-model.md "기존 사용자 이전"·user_mst·cd_dtl·시스템 설정 코드, decision-log D-032·D-036
// 이메일 구조 DB는 T-007 커밋(c856d08)의 04_development/db/01_schema.sql·02_seed.sql 로 만든다(git 이력에서 읽기만 함).
// 이 스크립트는 DB를 바꾸므로 끝에 반드시 reset.sh 로 되돌린다(실패해도 finally).
const { execFileSync } = require('child_process');
const path = require('path');
const { REPO, psql, psqlRaw, reset, api, Recorder } = require('./lib');
const R = new Recorder('mig');
const OLD = 'c856d08';
const SETUP = path.join(REPO, '04_development/db/setup.sh');
const TABLES = ['user_mst', 'role_mst', 'user_grp', 'menu_mst', 'menu_dtl', 'menu_user_role', 'cd_mst', 'cd_dtl'];

function psqlFile(sql) {
  return execFileSync('psql', ['-h', 'localhost', '-U', 'basetemplate', '-d', 'basetemplate', '-v', 'ON_ERROR_STOP=1', '-q', '-f', '-'], {
    env: { ...process.env, PGPASSWORD: 'local_dev_only' }, encoding: 'utf8', input: sql, stdio: ['pipe', 'pipe', 'pipe'],
  });
}
function runSetup() {
  try { const out = execFileSync(SETUP, { encoding: 'utf8', stdio: 'pipe' }); return { code: 0, out }; } catch (e) { return { code: e.status, out: String(e.stdout || '') + String(e.stderr || '') }; }
}
// 스키마 요약: 컬럼(이름순)·제약·인덱스. 컬럼 순서는 비교하지 않음(db/README: 이전한 DB는 새 컬럼이 끝에 붙음)
function schema() {
  return [
    psql(`SELECT table_name||'.'||column_name||' '||format_type(a.atttypid,a.atttypmod)||' nn='||a.attnotnull||' def='||coalesce(pg_get_expr(d.adbin,d.adrelid),'') FROM information_schema.columns c JOIN pg_class k ON k.relname=c.table_name AND k.relnamespace='public'::regnamespace JOIN pg_attribute a ON a.attrelid=k.oid AND a.attname=c.column_name LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum WHERE c.table_schema='public' ORDER BY 1`)
      .replace(/nextval\('[a-z_]+'::regclass\)/g, 'nextval'),
    psql("SELECT conrelid::regclass||' '||conname||' '||pg_get_constraintdef(oid) FROM pg_constraint WHERE connamespace='public'::regnamespace ORDER BY 1"),
    psql("SELECT tablename||' '||indexname||' '||indexdef FROM pg_indexes WHERE schemaname='public' ORDER BY 1"),
  ].join('\n');
}
const dataAll = () => TABLES.map((t) => t + ':' + psql(`SELECT * FROM ${t} ORDER BY 1,2`)).join('\n');
const colExists = (t, c) => psql(`SELECT count(*) FROM information_schema.columns WHERE table_schema='public' AND table_name='${t}' AND column_name='${c}'`) === '1';

// 이메일 구조 DB 만들기: 현재 테이블을 모두 지우고 T-007 스키마·기초 데이터를 넣은 뒤 사용자 추가
function buildOld(users, hash) {
  psql('DROP TABLE IF EXISTS menu_user_role, user_mst, user_grp, role_mst, menu_dtl, menu_mst, cd_dtl, cd_mst CASCADE');
  psqlFile(execFileSync('git', ['-C', REPO, 'show', `${OLD}:04_development/db/01_schema.sql`], { encoding: 'utf8' }));
  psqlFile(execFileSync('git', ['-C', REPO, 'show', `${OLD}:04_development/db/02_seed.sql`], { encoding: 'utf8' }));
  const vals = users.map(([id, email, nm, grp]) => `(${id}, '${email.replace(/'/g, "''")}', '${hash}', '${nm}', '${grp}', now() - interval '30 days', now() - interval '30 days')`).join(',');
  psql(`INSERT INTO user_mst(user_id, email, pwd_hash, user_nm, grp_cd, reg_dt, upd_dt) VALUES ${vals}; SELECT setval(pg_get_serial_sequence('user_mst','user_id'), (SELECT max(user_id) FROM user_mst))`);
}

(async () => {
  try {
    reset();
    const fresh = schema();
    const hash = psql("SELECT pwd_hash FROM user_mst WHERE login_id='admin'"); // admin1234 해시. 이전한 사용자 모두 이 비밀번호로 둠

    // ---------- 1. 정상 이전 ----------
    const users = [
      [1, 'admin@example.com', '홍길동', 'ADMIN_GRP', 'admin', '@ 앞부분'],
      [2, 'John.Doe@x.com', '존', 'DEFAULT', 'johndoe', '대문자·점 → 소문자·영숫자만'],
      [3, 'ab@x.com', '짧음', 'DEFAULT', 'user3', '2자 → 규칙 위반 → user+번호'],
      [4, '1abc@x.com', '숫자시작', 'DEFAULT', 'user4', '숫자로 시작 → user+번호'],
      [5, 'kim_01@x.com', '김', 'DEFAULT', 'kim01', '밑줄 제거'],
      [6, 'lee01@a.com', '이1', 'DEFAULT', 'lee01', '겹침: 번호 작은 쪽이 아이디를 가짐'],
      [7, 'Lee.01@b.com', '이2', 'DEFAULT', 'user7', '겹침: 번호 큰 쪽은 user+번호'],
      [8, '홍길동@x.com', '한글', 'DEFAULT', 'user8', '영숫자 없음 → user+번호'],
      [9, 'averyveryverylongname123@x.com', '김긴이름', 'DEFAULT', 'user9', '24자 → 20자 초과 → user+번호'],
      [10, 'abcd@x.com', '사자', 'DEFAULT', 'abcd', '4자(경계)'],
    ];
    buildOld(users.map((u) => u.slice(0, 4)), hash);
    psql("INSERT INTO cd_mst(cd, cd_nm, sort_ord) VALUES ('MIG_KEEP', '이전 보존 확인', 9); INSERT INTO cd_dtl(cd, dtl_cd, dtl_cd_nm) VALUES ('MIG_KEEP', 'K1', '보존')");
    R.check('TC-19-00', '준비: 이메일 구조 DB(T-007 스키마, login_id 없음, email NOT NULL UNIQUE, cd_dtl.cd_val 없음, 사용자 10명)', !colExists('user_mst', 'login_id') && !colExists('cd_dtl', 'cd_val') && psql('SELECT count(*) FROM user_mst') === '10', psql("SELECT string_agg(column_name, ',' ORDER BY ordinal_position) FROM information_schema.columns WHERE table_name='user_mst'"));
    const oldUsers = psql('SELECT user_id, email, pwd_hash, user_nm, grp_cd, reg_dt FROM user_mst ORDER BY 1');
    const oldOther = ['role_mst', 'user_grp', 'menu_mst', 'menu_dtl', 'menu_user_role', 'cd_mst'].map((t) => psql(`SELECT * FROM ${t} ORDER BY 1,2`)).join('\n')
      + psql("SELECT cd, dtl_cd, dtl_cd_nm, sort_ord, use_yn, rmk, reg_dt, upd_dt FROM cd_dtl ORDER BY 1,2");
    const t0 = psql('SELECT now()');

    let x = runSetup();
    R.check('TC-19-01', 'setup.sh 실행 → 성공(종료 0), user_mst에 login_id·login_fail_cnt·lock_yn·pwd_chg_dt 생김, cd_dtl.cd_val 생김', x.code === 0 && ['login_id', 'login_fail_cnt', 'lock_yn', 'pwd_chg_dt'].every((c) => colExists('user_mst', c)) && colExists('cd_dtl', 'cd_val'), x.out.slice(-600));
    const got = Object.fromEntries(psql('SELECT user_id, login_id FROM user_mst ORDER BY 1').split('\n').map((l) => l.split('|')));
    for (const [id, email, , , want, why] of users) {
      R.check(`TC-19-02-${id}`, `이전 아이디: ${email} → ${want} (${why}) (data-model 기존 사용자 이전, D-036)`, got[id] === want, got[id]);
    }
    R.check('TC-19-03', '이전한 사용자: 실패 횟수 0, 잠금 없음, pwd_chg_dt = 이전 시점(now()) (data-model)', psql(`SELECT count(*) FROM user_mst WHERE login_fail_cnt=0 AND NOT lock_yn AND pwd_chg_dt >= '${t0}'::timestamptz AND pwd_chg_dt <= now()`) === '10', psql('SELECT user_id, login_fail_cnt, lock_yn, pwd_chg_dt FROM user_mst ORDER BY 1'));
    R.check('TC-19-04', '이전 후 사용자의 이메일·비밀번호 해시·이름·그룹·등록일시 그대로, 사용자 수 그대로(관리자 추가 생성 없음)', psql('SELECT user_id, email, pwd_hash, user_nm, grp_cd, reg_dt FROM user_mst ORDER BY 1') === oldUsers, '');
    {
      const same = ['role_mst', 'user_grp', 'menu_mst', 'menu_dtl', 'menu_user_role'].every((t) => oldOther.includes(psql(`SELECT * FROM ${t} ORDER BY 1,2`)));
      const cdm = psql("SELECT * FROM cd_mst WHERE cd<>'SYS_CONFIG' ORDER BY 1,2");
      const cdd = psql("SELECT cd, dtl_cd, dtl_cd_nm, sort_ord, use_yn, rmk, reg_dt, upd_dt FROM cd_dtl WHERE cd<>'SYS_CONFIG' ORDER BY 1,2");
      R.check('TC-19-04b', '이전 후 다른 테이블 데이터(롤·그룹·메뉴·권한·코드, 테스트로 넣은 MIG_KEEP 포함) 그대로, 코드에는 SYS_CONFIG만 추가', same && oldOther.includes(cdm) && oldOther.endsWith(cdd) && psql("SELECT count(*) FROM cd_dtl WHERE cd='MIG_KEEP'") === '1', { same });
    }
    R.check('TC-19-05', '이전 후 SYS_CONFIG(정렬 5)·LOGIN_FAIL_LIMIT=5·PWD_CHG_CYCLE=12 생김, 기존 상세코드 코드값은 NULL (D-032)', psql("SELECT cd_nm||'|'||sort_ord FROM cd_mst WHERE cd='SYS_CONFIG'") === '시스템 설정|5' && psql("SELECT string_agg(dtl_cd||'='||cd_val, ',' ORDER BY dtl_cd) FROM cd_dtl WHERE cd='SYS_CONFIG'") === 'LOGIN_FAIL_LIMIT=5,PWD_CHG_CYCLE=12' && psql("SELECT count(*) FROM cd_dtl WHERE cd<>'SYS_CONFIG' AND cd_val IS NOT NULL") === '0', psql("SELECT dtl_cd, cd_val FROM cd_dtl WHERE cd='SYS_CONFIG'"));
    {
      const a = psqlRaw("BEGIN; INSERT INTO user_mst(login_id, email, pwd_hash, user_nm) VALUES ('nullmail1', NULL, 'h', 'x'), ('nullmail2', NULL, 'h', 'x'); ROLLBACK;");
      const b = psqlRaw("BEGIN; INSERT INTO user_mst(login_id, email, pwd_hash, user_nm) VALUES ('dupmail1', 'JOHN.DOE@X.COM', 'h', 'x'); ROLLBACK;");
      const c = psqlRaw("BEGIN; INSERT INTO user_mst(login_id, pwd_hash, user_nm) VALUES ('Bad_Id', 'h', 'x'); ROLLBACK;");
      R.check('TC-19-06', '이전 후 email NULL 허용(2건), 대소문자만 다른 이메일 중복 거절, login_id 규칙 CHECK 동작 (data-model user_mst)', a.ok && !b.ok && !c.ok, [a.out, b.out.split('\n')[0], c.out.split('\n')[0]]);
    }
    const migrated = schema();
    const diff = (x1, x2) => { const A = new Set(x1.split('\n')); const Bq = new Set(x2.split('\n')); return { onlyMigrated: [...A].filter((l) => !Bq.has(l)), onlyFresh: [...Bq].filter((l) => !A.has(l)) }; };
    const dd = diff(migrated, fresh);
    R.check('TC-19-07', '이전한 DB의 스키마(컬럼 이름·타입·NOT NULL·기본값, 제약, 인덱스)가 새로 만든 DB와 같음(컬럼 순서 제외) (D-036, db/README)', dd.onlyMigrated.length === 0 && dd.onlyFresh.length === 0, dd);
    {
      const a1 = await api(null, 'POST', '/api/auth/login', { loginId: 'admin', password: 'admin1234' });
      const a2 = await api(null, 'POST', '/api/auth/login', { loginId: 'johndoe', password: 'admin1234' });
      const a3 = await api(null, 'POST', '/api/auth/login', { loginId: 'user3', password: 'admin1234' });
      const me = a1.setCookie ? await api(a1.setCookie.split(';')[0], 'GET', '/api/auth/me') : { status: 0, json: {} };
      R.check('TC-19-08', '이전한 DB에서 아이디로 로그인: admin·johndoe·user3 (기존 비밀번호), admin은 관리자 그룹·변경 안내 없음', a1.status === 200 && a2.status === 200 && a3.status === 200 && me.json.grpCd === 'ADMIN_GRP' && me.json.pwdChangeDue === false, [a1.status, a2.status, a3.status, me.json]);
    }
    const d1 = dataAll(); const s1 = schema();
    x = runSetup();
    R.check('TC-19-09', 'setup.sh 다시 실행 → 성공, 스키마·데이터(아이디·pwd_chg_dt·수정일시 포함) 변화 없음 (data-model, db/README 여러 번 실행해도 안전)', x.code === 0 && dataAll() === d1 && schema() === s1, x.out.slice(-300));

    // ---------- 2. 정할 수 없는 경우: 전부 되돌림 ----------
    // 2: user3@ → user3, 3: user5@ → user5(겹침), 5: 규칙 위반 → user5. 3은 user5도 user3도 가질 수 없음
    buildOld([[1, 'admin@example.com', '홍길동', 'ADMIN_GRP'], [2, 'user3@x.com', '둘', 'DEFAULT'], [3, 'user5@x.com', '셋', 'DEFAULT'], [5, 'ab@x.com', '다섯', 'DEFAULT']], hash);
    const before = psql('SELECT * FROM user_mst ORDER BY 1');
    x = runSetup();
    R.check('TC-19-10', '아이디를 정할 수 없는 사용자가 있으면(2: user3@, 3: user5@, 5: 규칙 위반) → 오류(종료 코드 0 아님), user_mst는 이메일 구조 그대로(login_id 없음, 데이터 같음) (D-036 "그래도 정할 수 없으면 오류로 전부 되돌림")', x.code !== 0 && !colExists('user_mst', 'login_id') && psql('SELECT * FROM user_mst ORDER BY 1') === before, { code: x.code, out: x.out.slice(-500) });

    // ---------- 3. 설계서 해석이 갈리는 경우: 실제 동작만 기록 ----------
    // 3: user5@ → user5 후보, 5: 규칙 위반 → user5. data-model은 "겹치면 번호가 작은 사용자가 그 아이디"(→ 3이 user5, 5는 정할 수 없어 오류)로 읽히고,
    // db/README는 "규칙에 맞지 않는 사용자의 user+번호를 먼저 정함"(→ 5가 user5, 3은 user3)
    buildOld([[1, 'admin@example.com', '홍길동', 'ADMIN_GRP'], [3, 'user5@x.com', '셋', 'DEFAULT'], [5, 'ab@x.com', '다섯', 'DEFAULT']], hash);
    x = runSetup();
    R.note('TC-19-11', '참고(판정 보류): 이메일에서 만든 아이디(3: user5@x.com → user5)와 규칙 위반 사용자의 user+번호(5 → user5)가 겹침. 설계서(data-model)만으로는 3이 user5를 갖고 5가 오류인지, 5가 user5를 갖고 3이 user3인지 정해지지 않음', `종료 코드 ${x.code}, 결과 ${colExists('user_mst', 'login_id') ? psql("SELECT string_agg(user_id||'='||login_id, ', ' ORDER BY user_id) FROM user_mst") : '이전 안 됨(login_id 없음)'}`);
  } catch (e) {
    console.error(e);
    R.check('TC-19-EX', '스크립트 예외 없이 끝까지 실행', false, String(e.stderr || e.message).slice(0, 500));
  } finally {
    // 반드시 기초 상태로 되돌림
    let ok = true;
    try { reset(); } catch (e) { ok = false; console.error(e); }
    R.check('TC-19-99', '정리: reset.sh로 기초 상태(새 구조, 관리자 1명)로 되돌림', ok && colExists('user_mst', 'login_id') && psql("SELECT string_agg(login_id, ',') FROM user_mst") === 'admin' && psql('SELECT count(*) FROM cd_mst') === '5', psql("SELECT string_agg(login_id, ',') FROM user_mst"));
    R.save();
  }
})();
