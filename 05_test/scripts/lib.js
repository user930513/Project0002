// T-008/T-012 테스터 공용 도우미: API 호출, psql 조회, 결과 기록 (T-012: 아이디 로그인)
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const BASE = process.env.BASE || 'http://localhost:3307';
const REPO = path.resolve(__dirname, '../..');
const OUT = path.join(__dirname, 'results');
fs.mkdirSync(OUT, { recursive: true });

function psql(sql) {
  return execFileSync('psql', ['-h', 'localhost', '-U', 'basetemplate', '-d', 'basetemplate', '-qAtX', '-F', '|', '-c', sql], {
    env: { ...process.env, PGPASSWORD: 'local_dev_only' }, encoding: 'utf8',
  }).trim();
}
function psqlRaw(sql) {
  // 오류도 돌려받는다 (제약 위반 확인용)
  try {
    return { ok: true, out: psql(sql) };
  } catch (e) {
    return { ok: false, out: String(e.stderr || e.message) };
  }
}
function reset() {
  execFileSync(path.join(REPO, '04_development/db/reset.sh'), { stdio: 'pipe' });
}

async function api(cookie, method, p, body) {
  const res = await fetch(BASE + p, {
    method,
    redirect: 'manual',
    headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json = null;
  const text = await res.text();
  try { json = JSON.parse(text); } catch { json = text; }
  const sc = res.headers.get('set-cookie');
  return { status: res.status, json, setCookie: sc, location: res.headers.get('location') };
}
async function login(loginId, password) {
  const r = await api(null, 'POST', '/api/auth/login', { loginId, password });
  if (r.status !== 200) throw new Error('login failed ' + loginId + ' ' + r.status + ' ' + JSON.stringify(r.json));
  return r.setCookie.split(';')[0];
}
// 회원가입 (T-012: 아이디 필수, 이메일 선택)
async function signup(userNm, loginId, password, email = '') {
  return api(null, 'POST', '/api/auth/signup', { loginId, name: userNm, email, password, passwordConfirm: password });
}
// 로그인 시도만 (실패 응답 확인용)
async function tryLogin(loginId, password) {
  return api(null, 'POST', '/api/auth/login', { loginId, password });
}
const sleep = (ms) => new Promise((z) => setTimeout(z, ms));
const uid = (loginId) => Number(psql(`SELECT user_id FROM user_mst WHERE login_id='${loginId}'`));

class Recorder {
  constructor(name) { this.name = name; this.rows = []; }
  check(id, desc, pass, detail) {
    const row = { id, desc, pass: !!pass, detail: detail === undefined ? '' : (typeof detail === 'string' ? detail : JSON.stringify(detail)) };
    this.rows.push(row);
    console.log(`${row.pass ? 'PASS' : 'FAIL'} ${id} ${desc}${row.pass ? '' : ' :: ' + row.detail.slice(0, 600)}`);
    return row.pass;
  }
  note(id, desc, detail) {
    this.rows.push({ id, desc, pass: null, detail: String(detail) });
    console.log(`NOTE ${id} ${desc} :: ${detail}`);
  }
  save() {
    fs.writeFileSync(path.join(OUT, this.name + '.json'), JSON.stringify(this.rows, null, 1));
    const f = this.rows.filter((r) => r.pass === false).length; const n = this.rows.filter((r) => r.pass === null).length;
    console.log(`== ${this.name}: ${this.rows.length - n} checks, ${this.rows.length - n - f} pass, ${f} fail, ${n} notes`);
  }
}

module.exports = { BASE, REPO, psql, psqlRaw, reset, api, login, signup, tryLogin, sleep, uid, Recorder };
