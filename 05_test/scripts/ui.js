// T-008/T-012 Playwright 도우미 (셀렉터는 DOM 확인으로만 정함)
const { chromium } = require('playwright');
const { BASE } = require('./lib');
const W = (p, ms = 400) => p.waitForTimeout(ms);

async function newPage(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 } });
  const p = await ctx.newPage();
  p.dialogs = [];
  p.dialogAnswer = 'dismiss';
  p.on('dialog', async (d) => { p.dialogs.push(d.message()); if (p.dialogAnswer === 'accept') await d.accept(); else await d.dismiss(); });
  return p;
}
async function uiLogin(p, loginId, pw) {
  await p.goto(BASE + '/login');
  await p.fill('#loginId', loginId); await p.fill('#password', pw);
  await p.click('button[type=submit]');
  await p.waitForURL((u) => !u.toString().includes('/login'), { timeout: 15000 });
  await W(p, 800);
}
const sec = (p, i) => p.locator('main section').nth(i);
async function gotoGrid(p, path) {
  await p.goto(BASE + path);
  await p.waitForSelector('main .ag-root-wrapper', { timeout: 15000 });
  await W(p, 800);
}
async function rows(p, i) {
  return sec(p, i).locator('.ag-row').evaluateAll((rs) => rs
    .map((r) => ({ idx: Number(r.getAttribute('row-index')), cls: r.className, cells: Object.fromEntries([...r.querySelectorAll('[col-id]')].map((c) => [c.getAttribute('col-id'), c.textContent.trim()])) }))
    .sort((a, b) => a.idx - b.idx));
}
async function rowIdx(p, i, col, value) {
  const rs = await rows(p, i);
  const r = rs.find((x) => x.cells[col] === value);
  return r ? r.idx : -1;
}
const cell = (p, i, idx, col) => sec(p, i).locator(`.ag-row[row-index="${idx}"] [col-id="${col}"]`).first();
async function clickRow(p, i, col, value) {
  const idx = await rowIdx(p, i, col, value);
  if (idx < 0) throw new Error(`row not found ${col}=${value}`);
  await cell(p, i, idx, col).click();
  await W(p, 600);
  return idx;
}
// 셀 더블클릭 → 편집기가 열렸는지
async function opensEditor(p, i, idx, col) {
  await cell(p, i, idx, col).dblclick();
  await W(p, 400);
  const n = await sec(p, i).locator('.ag-cell-inline-editing').count() + await p.locator('.ag-popup-editor').count();
  if (n > 0) { await p.keyboard.press('Escape'); await W(p, 300); }
  return n > 0;
}
async function editText(p, i, idx, col, value) {
  await cell(p, i, idx, col).dblclick();
  await W(p, 300);
  const inp = sec(p, i).locator('.ag-cell-inline-editing input').first();
  if (await inp.count() === 0) throw new Error(`no editor ${col}`);
  await inp.fill(String(value));
  await p.keyboard.press('Enter');
  await W(p, 400);
}
async function editSelect(p, i, idx, col, label) {
  await cell(p, i, idx, col).dblclick();
  await W(p, 400);
  const opts = await selectOptions(p);
  const item = p.locator('.ag-select-list .ag-list-item, .ag-list .ag-list-item').filter({ hasText: new RegExp('^\\s*' + label + '\\s*$') }).first();
  if (await item.count() === 0) { await p.keyboard.press('Escape'); throw new Error(`option ${label} not in ${opts}`); }
  await item.click();
  await W(p, 500);
}
async function selectOptions(p) {
  // 셀 편집기가 select 일 때 목록을 연다
  let list = p.locator('.ag-select-list .ag-list-item, .ag-list .ag-list-item');
  if (await list.count() === 0) {
    const w = p.locator('.ag-cell-inline-editing .ag-picker-field-wrapper').first();
    if (await w.count()) { await w.click(); await W(p, 300); }
  }
  list = p.locator('.ag-select-list .ag-list-item, .ag-list .ag-list-item');
  return (await list.allTextContents()).map((x) => x.trim());
}
async function btn(p, i, name) { await sec(p, i).getByRole('button', { name, exact: true }).click(); await W(p, 800); }
async function hasBtn(p, i, name) { return (await sec(p, i).getByRole('button', { name, exact: true }).count()) > 0; }
async function alertText(p, i) { const a = sec(p, i).locator('[role=alert]'); return (await a.count()) ? (await a.first().innerText()) : ''; }
async function title(p, i) { return sec(p, i).locator('h2').first().innerText().catch(() => ''); }
async function menuText(p) {
  return p.locator('nav[aria-label="메뉴"]').evaluate((n) => [...n.querySelectorAll(':scope > ul > li')].map((li) => {
    const g = li.querySelector('button');
    return { group: g.textContent.replace(/[▼▶]/g, '').trim(), expanded: g.getAttribute('aria-expanded'), items: [...li.querySelectorAll('a')].map((a) => a.textContent.trim() + (a.getAttribute('aria-current') ? '*' : '')) };
  }));
}

async function chk(p, i, idx, col) {
  return cell(p, i, idx, col).locator('input[type=checkbox]').evaluate((e) => ({ checked: e.checked, disabled: e.disabled }));
}
async function clickChk(p, i, idx, col) { await cell(p, i, idx, col).locator('input[type=checkbox]').click({ force: true }); await W(p, 500); }
// 편집기에 긴 문자열을 넣고 실제 입력된 길이를 읽은 뒤 취소(Escape)
async function typeLen(p, i, idx, col, str) {
  await cell(p, i, idx, col).dblclick();
  await W(p, 300);
  const inp = sec(p, i).locator('.ag-cell-inline-editing input').first();
  if (await inp.count() === 0) throw new Error(`no editor ${col}`);
  await inp.fill('');
  await inp.pressSequentially(str, { delay: 0 });
  const n = await inp.evaluate((e) => ({ len: e.value.length, max: e.maxLength }));
  await p.keyboard.press('Escape');
  await W(p, 300);
  return n;
}
async function navTo(p, group, item) {
  for (let k = 0; k < 4; k++) {
    const link = p.locator('nav a', { hasText: item });
    if (await link.count() && await link.first().isVisible()) { await link.first().click(); await W(p, 1500); return; }
    await p.locator('nav button', { hasText: group }).click();
    await W(p, 600);
  }
  throw new Error('nav link not found ' + item);
}
module.exports = { typeLen, navTo, chk, clickChk, chromium, BASE, W, newPage, uiLogin, sec, gotoGrid, rows, rowIdx, cell, clickRow, opensEditor, editText, editSelect, selectOptions, btn, hasBtn, alertText, title, menuText };
