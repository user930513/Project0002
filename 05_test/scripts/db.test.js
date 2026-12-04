// T-008/T-012 TS-13 DB 스키마·제약·기초 데이터·reset.sh 반복 실행 (기대값은 03_design/data-model.md, T-012: D-032~D-036 반영)
const { psql, psqlRaw, reset, Recorder } = require('./lib');
const R = new Recorder('db');

// data-model.md 의 컬럼 정의: [컬럼, 타입, NOT NULL, 기본값 포함 문자열(없으면 null)]
const TS = 'timestamp with time zone';
const MODEL = {
  user_mst: [['user_id', 'bigint', true, 'nextval'], ['login_id', 'character varying(20)', true, null], ['email', 'character varying(255)', false, null], ['login_fail_cnt', 'integer', true, '0'], ['lock_yn', 'boolean', true, 'false'], ['pwd_chg_dt', TS, true, 'now()'], ['pwd_hash', 'character varying(255)', true, null], ['user_nm', 'character varying(100)', true, null], ['grp_cd', 'character varying(50)', true, "'DEFAULT'"], ['reg_dt', TS, true, 'now()'], ['upd_dt', TS, true, 'now()']],
  cd_mst: [['cd', 'character varying(50)', true, null], ['cd_nm', 'character varying(100)', true, null], ['sort_ord', 'integer', true, '0'], ['use_yn', 'boolean', true, 'true'], ['rmk', 'character varying(500)', false, null], ['reg_dt', TS, true, 'now()'], ['upd_dt', TS, true, 'now()']],
  cd_dtl: [['cd', 'character varying(50)', true, null], ['dtl_cd', 'character varying(50)', true, null], ['dtl_cd_nm', 'character varying(100)', true, null], ['cd_val', 'character varying(100)', false, null], ['sort_ord', 'integer', true, '0'], ['use_yn', 'boolean', true, 'true'], ['rmk', 'character varying(500)', false, null], ['reg_dt', TS, true, 'now()'], ['upd_dt', TS, true, 'now()']],
  role_mst: [['role_cd', 'character varying(50)', true, null], ['role_nm', 'character varying(100)', true, null], ['role_lvl', 'integer', true, null], ['sort_ord', 'integer', true, '0'], ['use_yn', 'boolean', true, 'true'], ['rmk', 'character varying(500)', false, null], ['reg_dt', TS, true, 'now()'], ['upd_dt', TS, true, 'now()']],
  user_grp: [['grp_cd', 'character varying(50)', true, null], ['grp_nm', 'character varying(100)', true, null], ['role_cd', 'character varying(50)', true, null], ['sort_ord', 'integer', true, '0'], ['use_yn', 'boolean', true, 'true'], ['rmk', 'character varying(500)', false, null], ['reg_dt', TS, true, 'now()'], ['upd_dt', TS, true, 'now()']],
  menu_mst: [['menu_cd', 'character varying(50)', true, null], ['menu_nm', 'character varying(100)', true, null], ['sort_ord', 'integer', true, '0'], ['use_yn', 'boolean', true, 'true'], ['reg_dt', TS, true, 'now()'], ['upd_dt', TS, true, 'now()']],
  menu_dtl: [['menu_cd', 'character varying(50)', true, null], ['menu_dtl_cd', 'character varying(50)', true, null], ['menu_dtl_nm', 'character varying(100)', true, null], ['menu_url', 'character varying(200)', true, null], ['sort_ord', 'integer', true, '0'], ['use_yn', 'boolean', true, 'true'], ['reg_dt', TS, true, 'now()'], ['upd_dt', TS, true, 'now()']],
  menu_user_role: [['grp_cd', 'character varying(50)', true, null], ['menu_cd', 'character varying(50)', true, null], ['menu_dtl_cd', 'character varying(50)', true, null], ['read_yn', 'boolean', true, 'false'], ['save_yn', 'boolean', true, 'false'], ['reg_dt', TS, true, 'now()'], ['upd_dt', TS, true, 'now()']],
};
const PK = { user_mst: 'user_id', cd_mst: 'cd', cd_dtl: 'cd,dtl_cd', role_mst: 'role_cd', user_grp: 'grp_cd', menu_mst: 'menu_cd', menu_dtl: 'menu_cd,menu_dtl_cd', menu_user_role: 'grp_cd,menu_cd,menu_dtl_cd' };
// FK: 테이블 → [컬럼들 → 참조테이블(컬럼들), ON DELETE]
const FK = [
  ['user_mst', 'grp_cd', 'user_grp', 'grp_cd', 'r'],
  ['cd_dtl', 'cd', 'cd_mst', 'cd', 'r'],
  ['user_grp', 'role_cd', 'role_mst', 'role_cd', 'r'],
  ['menu_dtl', 'menu_cd', 'menu_mst', 'menu_cd', 'r'],
  ['menu_user_role', 'grp_cd', 'user_grp', 'grp_cd', 'c'],
  ['menu_user_role', 'menu_cd,menu_dtl_cd', 'menu_dtl', 'menu_cd,menu_dtl_cd', 'c'],
];

function schemaSnapshot() {
  return psql(`SELECT table_name, column_name, data_type, character_maximum_length, is_nullable, column_default FROM information_schema.columns WHERE table_schema='public' ORDER BY table_name, column_name`)
    + psql(`SELECT conname, pg_get_constraintdef(oid) FROM pg_constraint WHERE connamespace='public'::regnamespace ORDER BY conrelid::regclass::text, conname`);
}
function dataSnapshot() {
  return ['role_mst', 'user_grp', 'menu_mst', 'menu_dtl', 'menu_user_role', 'cd_mst', 'cd_dtl'].map((t) => psql(`SELECT * FROM ${t} ORDER BY 1,2`).replace(/\|20\d\d-[^|]*\|20\d\d-[^|\n]*/g, '')).join('\n')
    + psql("SELECT user_id, login_id, email, user_nm, grp_cd, login_fail_cnt, lock_yn FROM user_mst ORDER BY 1");
}
const sqlOk = (id, desc, sql) => { const r = psqlRaw(`BEGIN; ${sql}; ROLLBACK;`); return R.check(id, desc, r.ok, r.out); };
const sqlFail = (id, desc, sql, re) => { const r = psqlRaw(`BEGIN; ${sql}; ROLLBACK;`); return R.check(id, desc, !r.ok && (!re || re.test(r.out)), r.out.trim().split('\n')[0]); };

reset();
// 13-01 테이블 목록
const tables = psql("SELECT string_agg(table_name, ',' ORDER BY table_name) FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE'");
R.check('TC-13-01', '테이블 8개(user_mst, role_mst, user_grp, menu_mst, menu_dtl, menu_user_role, cd_mst, cd_dtl)만 존재, 예전 테이블 없음', tables === 'cd_dtl,cd_mst,menu_dtl,menu_mst,menu_user_role,role_mst,user_grp,user_mst', tables);

// 13-02 컬럼
for (const [t, cols] of Object.entries(MODEL)) {
  const rows = psql(`SELECT column_name, format_type(a.atttypid, a.atttypmod), a.attnotnull, pg_get_expr(d.adbin, d.adrelid)
    FROM information_schema.columns c JOIN pg_attribute a ON a.attrelid='${t}'::regclass AND a.attname=c.column_name
    LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum
    WHERE c.table_schema='public' AND c.table_name='${t}'`).split('\n').map((l) => l.split('|'));
  const diffs = [];
  const names = rows.map((r) => r[0]).sort().join();
  if (names !== cols.map((c) => c[0]).sort().join()) diffs.push(`컬럼 목록 실제=${names}`);
  for (const [c, type, nn, def] of cols) {
    const r = rows.find((x) => x[0] === c);
    if (!r) continue;
    if (r[1] !== type) diffs.push(`${c} 타입 ${r[1]}≠${type}`);
    if ((r[2] === 't') !== nn) diffs.push(`${c} NOT NULL ${r[2]}`);
    if (def === null ? r[3] !== '' : !r[3].includes(def)) diffs.push(`${c} 기본값 '${r[3]}'≠${def}`);
  }
  R.check('TC-13-02-' + t, `${t} 컬럼·타입·NOT NULL·기본값이 데이터 모델과 같음`, diffs.length === 0, diffs);
}
// 13-03 PK / UNIQUE / FK
for (const [t, pk] of Object.entries(PK)) {
  const got = psql(`SELECT string_agg(a.attname, ',' ORDER BY array_position(c.conkey, a.attnum)) FROM pg_constraint c JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum = ANY(c.conkey) WHERE c.conrelid='${t}'::regclass AND c.contype='p'`);
  R.check('TC-13-03-pk-' + t, `${t} PK = (${pk})`, got === pk, got);
}
const uq = psql(`SELECT conrelid::regclass||':'||pg_get_constraintdef(oid) FROM pg_constraint WHERE contype='u' AND connamespace='public'::regnamespace ORDER BY 1`);
R.check('TC-13-03-uq', 'UNIQUE: user_mst.login_id, menu_dtl.menu_url (T-012: email은 제약이 아니라 대소문자 무시 UNIQUE 인덱스로 확인, TC-13-03-uq2)', uq.includes('user_mst:UNIQUE (login_id)') && uq.includes('menu_dtl:UNIQUE (menu_url)') && !uq.includes('user_mst:UNIQUE (email)'), uq);
{
  const ix = psql("SELECT indexdef FROM pg_indexes WHERE schemaname='public' AND tablename='user_mst' AND indexdef ILIKE '%UNIQUE%' AND indexdef ILIKE '%lower%'");
  R.check('TC-13-03-uq2', 'user_mst.email: 값이 있으면 대소문자 무시 UNIQUE (lower(email) UNIQUE 인덱스)', /lower\(\(?email/i.test(ix), ix);
  const ck = psql("SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid='user_mst'::regclass AND contype='c'");
  R.check('TC-13-03-ck', 'user_mst.login_id CHECK ^[a-z][a-z0-9]{3,19}$', ck.includes('^[a-z][a-z0-9]{3,19}$'), ck);
}
for (const [t, cols, rt, rcols, del] of FK) {
  const got = psql(`SELECT confrelid::regclass||'('||(SELECT string_agg(a.attname, ',' ORDER BY array_position(c.confkey, a.attnum)) FROM pg_attribute a WHERE a.attrelid=c.confrelid AND a.attnum=ANY(c.confkey))||')|'||confdeltype::text||'|'||(SELECT string_agg(a.attname, ',' ORDER BY array_position(c.conkey, a.attnum)) FROM pg_attribute a WHERE a.attrelid=c.conrelid AND a.attnum=ANY(c.conkey)) FROM pg_constraint c WHERE c.contype='f' AND c.conrelid='${t}'::regclass`).split('\n');
  const want = `${rt}(${rcols})|${del}|${cols}`;
  R.check(`TC-13-03-fk-${t}-${cols}`, `FK ${t}(${cols}) → ${rt}(${rcols}) ON DELETE ${del === 'r' ? 'RESTRICT' : 'CASCADE'}`, got.includes(want), got);
}
const fkCount = psql("SELECT count(*) FROM pg_constraint WHERE contype='f' AND connamespace='public'::regnamespace");
R.check('TC-13-03-fkcount', 'FK는 데이터 모델의 6개만', fkCount === '6', fkCount);

// 13-04 CHECK·제약 동작
sqlFail('TC-13-04a', 'role_lvl 0 입력 → 거절', "INSERT INTO role_mst(role_cd, role_nm, role_lvl) VALUES ('X','x',0)");
sqlFail('TC-13-04b', 'role_lvl 10 입력 → 거절', "INSERT INTO role_mst(role_cd, role_nm, role_lvl) VALUES ('X','x',10)");
sqlOk('TC-13-04c', 'role_lvl 1, 9 입력 → 허용', "INSERT INTO role_mst(role_cd, role_nm, role_lvl) VALUES ('X1','x',1),('X9','x',9)");
sqlFail('TC-13-04d', "menu_url 'abc'(/로 시작 안 함) → 거절", "INSERT INTO menu_dtl(menu_cd, menu_dtl_cd, menu_dtl_nm, menu_url) VALUES ('BASE','X','x','abc')");
sqlFail('TC-13-04e', 'menu_url 중복(/users) → 거절', "INSERT INTO menu_dtl(menu_cd, menu_dtl_cd, menu_dtl_nm, menu_url) VALUES ('BASE','X','x','/users')");
sqlFail('TC-13-04f', 'save_yn=true, read_yn=false → 거절(CHECK)', "INSERT INTO menu_user_role(grp_cd, menu_cd, menu_dtl_cd, read_yn, save_yn) VALUES ('ADMIN_GRP','SYS','USER',false,true)");
sqlOk('TC-13-04g', 'read_yn=true, save_yn=false → 허용', "INSERT INTO menu_user_role(grp_cd, menu_cd, menu_dtl_cd, read_yn, save_yn) VALUES ('ADMIN_GRP','SYS','USER',true,false)");
sqlFail('TC-13-04h', '상세코드 있는 cd_mst 삭제 → 거절(RESTRICT)', "DELETE FROM cd_mst WHERE cd='REGION'");
sqlFail('TC-13-04i', '소메뉴 있는 menu_mst 삭제 → 거절(RESTRICT)', "DELETE FROM menu_mst WHERE menu_cd='BASE'");
sqlFail('TC-13-04j', '사용자 있는 user_grp 삭제 → 거절(RESTRICT)', "DELETE FROM user_grp WHERE grp_cd='ADMIN_GRP'");
sqlFail('TC-13-04k', '그룹이 쓰는 role_mst 삭제 → 거절(RESTRICT)', "DELETE FROM role_mst WHERE role_cd='USER'");
{
  const r = psqlRaw("BEGIN; DELETE FROM user_grp WHERE grp_cd='DEFAULT'; SELECT count(*) FROM menu_user_role WHERE grp_cd='DEFAULT'; ROLLBACK;");
  R.check('TC-13-04l', '그룹 삭제 시 menu_user_role CASCADE 삭제', r.ok && r.out.trim().endsWith('0'), r.out);
  const r2 = psqlRaw("BEGIN; DELETE FROM menu_dtl WHERE menu_cd='BASE' AND menu_dtl_cd='CODE'; SELECT count(*) FROM menu_user_role WHERE menu_dtl_cd='CODE'; ROLLBACK;");
  R.check('TC-13-04m', '소메뉴 삭제 시 menu_user_role CASCADE 삭제', r2.ok && r2.out.trim().endsWith('0'), r2.out);
}
sqlFail('TC-13-04n', 'user_mst.email 중복(대소문자만 다름 ADMIN@EXAMPLE.COM) → 거절', "INSERT INTO user_mst(login_id, email, pwd_hash, user_nm) VALUES ('dupmail','ADMIN@EXAMPLE.COM','h','x')");
sqlOk('TC-13-04n2', 'user_mst.email NULL 2건 → 허용(선택 입력)', "INSERT INTO user_mst(login_id, email, pwd_hash, user_nm) VALUES ('nomail1',NULL,'h','x'),('nomail2',NULL,'h','x')");
sqlFail('TC-13-04n3', 'user_mst.login_id 중복(admin) → 거절', "INSERT INTO user_mst(login_id, pwd_hash, user_nm) VALUES ('admin','h','x')");
for (const [k, v] of [['3자', 'abc'], ['21자', 'a' + '1'.repeat(20)], ['숫자 시작', '1abc'], ['대문자', 'Abcd'], ['밑줄', 'ab_cd']]) {
  sqlFail('TC-13-04p-' + k, `login_id ${k}(${v}) → 거절(길이 또는 CHECK)`, `INSERT INTO user_mst(login_id, pwd_hash, user_nm) VALUES ('${v}','h','x')`);
}
sqlOk('TC-13-04p-ok', 'login_id 4자(abcd)·20자 → 허용', `INSERT INTO user_mst(login_id, pwd_hash, user_nm) VALUES ('abcd','h','x'),('a${'1'.repeat(19)}','h','x')`);
{
  const r = psqlRaw("BEGIN; INSERT INTO user_mst(login_id, pwd_hash, user_nm) VALUES ('dflt','h','x'); SELECT grp_cd||'|'||login_fail_cnt||'|'||lock_yn||'|'||(abs(extract(epoch from now()-pwd_chg_dt))<5) FROM user_mst WHERE login_id='dflt'; ROLLBACK;");
  R.check('TC-13-04o', 'user_mst 기본값: grp_cd DEFAULT, login_fail_cnt 0, lock_yn false, pwd_chg_dt now()', r.ok && r.out.trim().endsWith('DEFAULT|0|false|true'), r.out);
}

// 13-05 기초 데이터
const q = (sql) => psql(sql).replace(/\n/g, ' / ');
R.check('TC-13-05a', 'role_mst: ADMIN 관리자 9 정렬1, USER 일반 1 정렬2 (D-026, D-029)', q("SELECT role_cd, role_nm, role_lvl, sort_ord, use_yn FROM role_mst ORDER BY sort_ord") === 'ADMIN|관리자|9|1|t / USER|일반|1|2|t', q('SELECT role_cd, role_nm, role_lvl, sort_ord, use_yn FROM role_mst ORDER BY sort_ord'));
R.check('TC-13-05b', 'user_grp: ADMIN_GRP 관리자 그룹(ADMIN, 1), DEFAULT 기본 그룹(USER, 2)', q("SELECT grp_cd, grp_nm, role_cd, sort_ord, use_yn FROM user_grp ORDER BY sort_ord") === 'ADMIN_GRP|관리자 그룹|ADMIN|1|t / DEFAULT|기본 그룹|USER|2|t', q('SELECT grp_cd, grp_nm, role_cd, sort_ord, use_yn FROM user_grp ORDER BY sort_ord'));
R.check('TC-13-05c', 'menu_mst: SYS 시스템 관리(1), BASE 기준정보(2)', q("SELECT menu_cd, menu_nm, sort_ord, use_yn FROM menu_mst ORDER BY sort_ord") === 'SYS|시스템 관리|1|t / BASE|기준정보|2|t', q('SELECT menu_cd, menu_nm, sort_ord, use_yn FROM menu_mst ORDER BY sort_ord'));
const md = q("SELECT menu_cd, menu_dtl_cd, menu_dtl_nm, menu_url, use_yn FROM menu_dtl ORDER BY menu_cd DESC, sort_ord");
R.check('TC-13-05d', 'menu_dtl: SYS USER /users, GRP /groups, ROLE /roles, MENU /menus, BASE CODE /codes (정렬순)', md === 'SYS|USER|사용자 관리|/users|t / SYS|GRP|그룹 관리|/groups|t / SYS|ROLE|롤 관리|/roles|t / SYS|MENU|메뉴 관리|/menus|t / BASE|CODE|코드 관리|/codes|t', md);
const mur = q('SELECT grp_cd, menu_cd, menu_dtl_cd, read_yn, save_yn FROM menu_user_role ORDER BY 1,2,3');
R.check('TC-13-05e', 'menu_user_role: DEFAULT 코드 관리 조회·저장 1건만', mur === 'DEFAULT|BASE|CODE|t|t', mur);
const cm = q('SELECT cd, sort_ord FROM cd_mst ORDER BY sort_ord');
R.check('TC-13-06a', 'cd_mst 5건: 샘플 4건 정렬순서 1~4 (D-020) + SYS_CONFIG 시스템 설정 정렬 5 (D-032)', psql('SELECT count(*) FROM cd_mst') === '5' && psql("SELECT string_agg(sort_ord::text, ',' ORDER BY sort_ord) FROM cd_mst WHERE cd<>'SYS_CONFIG'") === '1,2,3,4' && psql("SELECT cd_nm||'|'||sort_ord||'|'||use_yn FROM cd_mst WHERE cd='SYS_CONFIG'") === '시스템 설정|5|true', cm);
R.check('TC-13-06b', 'cd_dtl 20건: 샘플 18건 (D-020) + SYS_CONFIG 2건', psql('SELECT count(*) FROM cd_dtl') === '20' && psql("SELECT count(*) FROM cd_dtl WHERE cd<>'SYS_CONFIG'") === '18', psql('SELECT count(*) FROM cd_dtl'));
const sc = q("SELECT dtl_cd||'|'||dtl_cd_nm||'|'||cd_val||'|'||use_yn FROM cd_dtl WHERE cd='SYS_CONFIG' ORDER BY dtl_cd");
R.check('TC-13-06c', 'SYS_CONFIG 상세: LOGIN_FAIL_LIMIT 로그인 실패 허용 횟수=5, PWD_CHG_CYCLE 비밀번호 변경 주기(개월)=12, 사용 (D-032)', sc === 'LOGIN_FAIL_LIMIT|로그인 실패 허용 횟수|5|true / PWD_CHG_CYCLE|비밀번호 변경 주기(개월)|12|true', sc);
R.check('TC-13-06d', '샘플 상세코드 18건의 코드값(cd_val)은 비어 있음(NULL)', psql("SELECT count(*) FROM cd_dtl WHERE cd<>'SYS_CONFIG' AND cd_val IS NOT NULL") === '0');
const au = q("SELECT login_id||'|'||email||'|'||user_nm||'|'||grp_cd||'|'||login_fail_cnt||'|'||lock_yn FROM user_mst");
R.check('TC-13-07', '사용자는 개발용 관리자 1명: 아이디 admin, admin@example.com, 홍길동, ADMIN_GRP, 실패 0, 잠금 없음', au === 'admin|admin@example.com|홍길동|ADMIN_GRP|0|false', au);

// 13-08 reset.sh 반복 실행
const s1 = schemaSnapshot(); const d1 = dataSnapshot();
psql("INSERT INTO cd_mst(cd, cd_nm) VALUES ('DIRTY','x'); UPDATE role_mst SET role_nm='변경' WHERE role_cd='USER'; DELETE FROM menu_user_role;");
let err = null;
try { reset(); reset(); } catch (e) { err = String(e.stderr || e.message); }
R.check('TC-13-08a', 'reset.sh 2회 연속 실행 → 오류 없음', err === null, err);
R.check('TC-13-08b', 'reset.sh 후 스키마 동일', schemaSnapshot() === s1);
R.check('TC-13-08c', 'reset.sh 후 데이터가 기초 상태(테스트 변경 제거, 지운 권한 복구)', dataSnapshot() === d1, '');
const adminOk = psql("SELECT count(*) FROM user_mst WHERE login_id='admin' AND email='admin@example.com' AND grp_cd='ADMIN_GRP'");
R.check('TC-13-08d', 'reset.sh 후 관리자 계정 다시 생성', adminOk === '1');
R.save();
