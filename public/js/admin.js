// 관리 화면: 오늘 현황, 명단, 기간 집계, 설정, 사용설명서
import {
  h, put, todayStr, timeStr, dateLabel, shiftDate, TYPES, TYPE_KEYS, TYPE_INFO, TYPE_COLORS,
  typeCountText, normalizeTypes, colorOf, newWalkInId, byName,
  toast, confirmBox, openModal, friendlyError, won, displayId, isWeekend,
  PERIOD_DAY, PERIOD_MAX_DAYS, defaultPeriod, shiftMonthDate, daysBetween, isDateStr,
} from './util.js';
import { buildPeriod, dayHeadText, priceOf } from './month.js';
import { printDaily, printPeriod } from './print.js';
import { downloadPeriodXlsx } from './export.js';
import { sectionGuide } from './guide.js';
import { funConfig, dayTag, eventsOn } from './fun.js';

const SECTIONS = [
  { key: 'today', label: '오늘 현황', render: sectionToday },
  { key: 'staff', label: '명단', render: sectionStaff },
  { key: 'month', label: '기간 집계', render: sectionPeriod },
  { key: 'settings', label: '설정', render: sectionSettings },
  { key: 'tablet', label: '갤탭 설정', render: sectionTablet },
  { key: 'guide', label: '사용설명서', render: sectionGuide },
];

export function renderAdmin(root, ctx) {
  const { store, user, go } = ctx;
  const state = { staff: [], settings: {}, staffReady: false, settingsReady: false };
  let key = sessionStorage.getItem('admin-tab') || 'today';
  if (!SECTIONS.some((s) => s.key === key)) key = 'today';
  let current = null;

  const titleEl = h('span.a-brand-sub');
  const navBtns = {};
  const nav = h('nav.a-nav', { 'aria-label': '관리 메뉴' }, SECTIONS.map((s) => {
    navBtns[s.key] = h('button.a-nav-btn', { onclick: () => show(s.key) }, s.label);
    return navBtns[s.key];
  }));
  const main = h('main.a-main');
  root.append(h('div.admin',
    h('header.a-head',
      h('div.a-brand', h('strong', '급식 관리'), titleEl),
      nav,
      h('div.a-head-actions',
        h('button.btn.primary', { onclick: () => go('', '/kiosk') }, '체크 화면 열기'),
        h('button.btn.ghost', {
          title: user.email,
          onclick: async () => { if (await confirmBox({ title: '로그아웃할까요?', ok: '로그아웃' })) store.signOut(); },
        }, '로그아웃'))),
    main));

  function show(k) {
    key = k;
    sessionStorage.setItem('admin-tab', k);
    for (const [kk, b] of Object.entries(navBtns)) b.setAttribute('aria-current', kk === k ? 'page' : 'false');
    if (current && current.cleanup) current.cleanup();
    put(main);
    const sec = SECTIONS.find((s) => s.key === k);
    current = sec.render(main, { ...ctx, state }) || {};
  }

  const unsubStaff = store.watchStaff((list) => {
    state.staff = list.sort(byName);
    state.staffReady = true;
    current && current.update && current.update('staff');
  });
  const unsubSettings = store.watchSettings((s) => {
    state.settings = s || {};
    state.settingsReady = true;
    titleEl.textContent = state.settings.title || '';
    current && current.update && current.update('settings');
  });
  show(key);

  return () => {
    unsubStaff(); unsubSettings();
    if (current && current.cleanup) current.cleanup();
  };
}

// ── 공통 조각 ─────────────────────────────────────────

function sectionHead(title, ...actions) {
  return h('div.a-sec-head', h('h2', title), h('div.a-sec-actions', ...actions));
}

function typeOptions(value) {
  const keys = TYPE_KEYS.includes(value) || !value ? TYPE_KEYS : [...TYPE_KEYS, value];
  return keys.map((t) => h('option', { value: t, selected: t === value }, TYPES[t] || t));
}
function typeSelect(value, onchange) {
  return h('select', { onchange, 'aria-label': '구분' }, typeOptions(value));
}

/** 엑셀 둘째 칸 글자로 구분을 짐작한다 */
function guessType(text) {
  const t = String(text || '').trim();
  if (!t) return null;
  const exact = TYPE_KEYS.find((k) => TYPES[k] === t);
  if (exact) return exact;
  const part = TYPE_KEYS.find((k) => t.includes(TYPES[k]));
  if (part) return part;
  if (TYPE_KEYS.includes('employee') && /직원|행정|주무관|공무직|조리/.test(t)) return 'employee';
  if (TYPE_KEYS.includes('teacher') && /교사|교원|선생/.test(t)) return 'teacher';
  return null;
}

/** 명단에 없는 사람(외부인 등)을 이름을 적어 기록한다 */
function openWalkInAdd(store, date) {
  const walkTypes = TYPE_KEYS.filter((t) => TYPE_INFO[t].walkIn);
  let type = walkTypes[0] || TYPE_KEYS[0];
  const nameIn = h('input', { type: 'text', inputmode: 'text', enterkeyhint: 'done', maxlength: 20, required: true, autocomplete: 'off', 'aria-label': '이름' });
  const memoIn = h('input', { type: 'text', inputmode: 'text', enterkeyhint: 'done', maxlength: 30, autocomplete: 'off', placeholder: '예: 학부모, 실습생, 업체', 'aria-label': '소속이나 용무' });
  const close = openModal(h('form.walkin-form', {
    onsubmit: async (e) => {
      e.preventDefault();
      const name = nameIn.value.trim();
      if (!name) return;
      const { done } = store.checkIn({ date, staff: { id: newWalkInId(), name, memo: memoIn.value.trim(), type }, by: 'admin' });
      try { await done; toast(`${name} 기록을 추가했습니다.`, 'ok'); close(); } catch (ex) { toast(friendlyError(ex), 'error'); }
    },
  },
  h('h2', '명단에 없는 사람 추가'),
  h('p.modal-body', `${dateLabel(date, true)} 식사로 기록합니다. 1일 식권을 산 외부인처럼 명단에 없는 사람에게 씁니다.`),
  h('label.field', h('span.field-label', '구분'), typeSelect(type, (e) => { type = e.target.value; })),
  h('label.field', h('span.field-label', '이름'), nameIn),
  h('label.field', h('span.field-label', '소속이나 용무 (적지 않아도 됩니다)'), memoIn),
  h('div.modal-actions',
    h('button.btn.ghost', { type: 'button', onclick: () => close() }, '닫기'),
    h('button.btn.primary', { type: 'submit' }, '기록 추가'))));
  // 태블릿에서 키보드가 바로 뜨도록 누른 그 순간에 고른다(setTimeout 안에서 고르면 키보드가 안 뜬다)
  nameIn.focus();
}

// ── 오늘 현황 ─────────────────────────────────────────

function sectionToday(el, { store, state }) {
  let date = todayStr();
  let meals = [];
  let cancels = [];
  let loaded = false;
  let unsub = () => {};
  let unsubCancels = () => {};
  let filter = 'all';

  const dateInput = h('input', { type: 'date', value: date, onchange: () => { if (dateInput.value) setDate(dateInput.value); } });
  const summary = h('p.a-summary');
  const ateBox = h('div');
  const restBox = h('div');
  const search = h('input', { type: 'search', placeholder: '이름 찾기', 'aria-label': '이름 찾기', oninput: draw });
  const filterBtns = h('div.seg');

  el.append(
    sectionHead('오늘 현황',
      h('div.date-nav',
        h('button.btn.ghost.icon', { 'aria-label': '전날', onclick: () => setDate(shiftDate(date, -1)) }, '‹'),
        dateInput,
        h('button.btn.ghost.icon', { 'aria-label': '다음 날', onclick: () => setDate(shiftDate(date, 1)) }, '›'),
        h('button.btn.ghost', { onclick: () => setDate(todayStr()) }, '오늘')),
      h('button.btn', { onclick: doPrint }, '이 날 명단 인쇄')),
    summary,
    h('div.a-cols',
      h('section.panel', h('h3', '먹은 사람'), ateBox),
      h('section.panel',
        h('div.panel-head',
          h('h3', '아직 체크하지 않은 사람'),
          h('button.btn.small', { onclick: () => openWalkInAdd(store, date) }, '명단에 없는 사람 추가')),
        h('p.muted.small', '빠뜨린 사람은 추가를 누르면 기록됩니다. 1일 식권을 산 외부인은 명단에 없는 사람 추가로 적습니다.'),
        h('div.panel-tools', filterBtns, search),
        restBox)));

  function setDate(d) {
    date = d;
    dateInput.value = d;
    loaded = false;
    unsub();
    unsubCancels();
    cancels = [];
    unsub = store.watchMealsByDate(date, (list) => { meals = list; loaded = true; draw(); });
    unsubCancels = store.watchCancelsByDate(date, (list) => { cancels = list; draw(); });
    draw();
  }

  function draw() {
    const s = state.settings;
    const noMeal = (s.noMealDays || []).includes(date);
    put(summary, 
      h('strong', dateLabel(date, true)),
      ` ${meals.length ? typeCountText(meals) + ', ' : ''}모두 ${meals.length}명이 먹었습니다.`,
      cancels.length ? ` 취소한 기록 ${cancels.length}건.` : '',
      noMeal ? h('span.tag.warn', '급식 없는 날로 설정됨') : null,
      isWeekend(date) ? h('span.tag', '주말') : null);

    const sorted = meals.slice().sort((a, b) => a.checkedAt - b.checkedAt);
    // 확인했다가 취소한 기록(태블릿에서 취소했거나 관리자가 지운 것)
    const undone = cancels.slice().sort((a, b) => a.cancelledAt - b.cancelledAt);
    const cancelBox = loaded && undone.length ? h('div.a-cancels',
      h('h4', `취소한 기록 ${undone.length}건`),
      h('table.tbl',
        h('thead', h('tr', h('th', '확인'), h('th', '취소'), h('th', '이름'), h('th', '구분'), h('th', '취소한 곳'))),
        h('tbody', undone.map((c) => h('tr',
          h('td.time', timeStr(c.checkedAt)),
          h('td.time', timeStr(c.cancelledAt)),
          h('td', c.name, c.memo ? h('span.memo', c.memo) : null),
          h('td', h('span.type-dot', { dataset: { type: c.type } }, TYPES[c.type] || c.type)),
          h('td.muted', c.by === 'admin' ? '관리자 삭제' : '태블릿')))))) : null;
    put(ateBox, !loaded ? h('p.muted', '불러오는 중') : sorted.length === 0
      ? h('p.empty', '아직 기록이 없습니다.')
      : h('table.tbl',
        h('thead', h('tr', h('th', '시각'), h('th', '이름'), h('th', '구분'), h('th', '방식'), h('th', { class: 'num' }, ''))),
        h('tbody', sorted.map((m) => h('tr',
          h('td.time', timeStr(m.checkedAt)),
          h('td', m.name, m.memo ? h('span.memo', m.memo) : null),
          h('td', h('span.type-dot', { dataset: { type: m.type } }, TYPES[m.type] || m.type)),
          h('td.muted', m.by === 'admin' ? '관리자 추가' : m.signed ? '서명' : '태블릿'),
          h('td.num', h('button.btn.small.ghost', {
            onclick: async () => {
              const ok = await confirmBox({ title: `${m.name} 기록을 지울까요?`, body: `${dateLabel(date)} ${timeStr(m.checkedAt)} 기록입니다. 지운 기록은 취소한 기록에 남습니다.`, ok: '지우기', danger: true });
              if (!ok) return;
              try { await store.cancelMeal(m, 'admin'); toast('기록을 지웠습니다.'); } catch (e) { toast(friendlyError(e), 'error'); }
            },
          }, '삭제')))))), cancelBox);

    if (filter !== 'all' && !TYPE_KEYS.includes(filter)) filter = 'all';
    filterBtns.replaceChildren(...['all', ...TYPE_KEYS].map((t) => h('button', {
      dataset: { v: t }, 'aria-pressed': String(t === filter), onclick: () => { filter = t; draw(); },
    }, t === 'all' ? '전체' : TYPES[t])));
    const ateIds = new Set(meals.map((m) => m.staffId));
    const q = search.value.trim();
    const rest = state.staff.filter((p) => p.active !== false && !ateIds.has(p.id)
      && (filter === 'all' || p.type === filter) && (!q || p.name.includes(q)));
    put(restBox, !state.staffReady ? h('p.muted', '불러오는 중') : rest.length === 0
      ? h('p.empty', q ? '찾는 이름이 없습니다.' : '모두 체크했습니다.')
      : h('ul.rest-list', rest.map((p) => h('li',
        h('span', p.name, p.memo ? h('span.memo', p.memo) : null, h('span.type-dot', { dataset: { type: p.type } }, TYPES[p.type] || p.type)),
        h('button.btn.small', {
          onclick: async (e) => {
            const btn = e.currentTarget;
            btn.disabled = true;
            const { done } = store.checkIn({ date, staff: p, by: 'admin' });
            try { await done; toast(`${p.name} 추가했습니다.`, 'ok'); } catch (ex) { toast(friendlyError(ex), 'error'); btn.disabled = false; }
          },
        }, '추가')))));
  }

  async function doPrint() {
    let signs = {};
    if (meals.some((m) => m.signed)) {
      try { signs = await store.getSignsInRange(date, date); } catch (e) { toast(friendlyError(e), 'error'); }
    }
    printDaily({ date, meals, cancels, settings: state.settings, signs });
  }

  setDate(date);
  return { update: draw, cleanup: () => { unsub(); unsubCancels(); } };
}

// ── 명단 ─────────────────────────────────────────────

function sectionStaff(el, { store, state }) {
  let filter = 'active';
  const nameIn = h('input', { type: 'text', placeholder: '이름', required: true, 'aria-label': '이름' });
  let newType = TYPE_KEYS[0];
  const typeIn = typeSelect(newType, (e) => { newType = e.target.value; });
  const memoIn = h('input', { type: 'text', placeholder: '비고 (과목 등, 같은 이름 구분용)', 'aria-label': '비고' });
  const search = h('input', { type: 'search', placeholder: '이름 찾기', 'aria-label': '이름 찾기', oninput: draw });
  const countEl = h('p.muted');
  const tableBox = h('div.tbl-wrap');
  const filterBtns = h('div.seg');

  el.append(
    sectionHead('명단', h('button.btn', { onclick: openPaste }, '엑셀에서 붙여넣기')),
    h('form.add-row', {
      onsubmit: async (e) => {
        e.preventDefault();
        const name = nameIn.value.trim();
        if (!name) return;
        const memo = memoIn.value.trim();
        const same = state.staff.find((s) => s.name === name && (s.memo || '') === memo);
        if (same && !(await confirmBox({
          title: `${name} 선생님이 이미 있습니다`,
          body: '동명이인이면 비고에 과목이나 학년을 적어 구분하세요. 그래도 추가할까요?',
          ok: '추가',
        }))) return;
        try {
          await store.addStaff([{ name, type: newType, memo }]);
          toast(`${name} 추가했습니다.`, 'ok');
          nameIn.value = ''; memoIn.value = ''; nameIn.focus();
        } catch (ex) { toast(friendlyError(ex), 'error'); }
      },
    }, nameIn, typeIn, memoIn, h('button.btn.primary', { type: 'submit' }, '추가')),
    h('div.panel-tools', filterBtns, search),
    countEl,
    tableBox);

  function draw() {
    if (!['active', 'inactive', 'all', ...TYPE_KEYS].includes(filter)) filter = 'active';
    const FILTERS = [['active', '재직 전체'], ...TYPE_KEYS.map((t) => [t, TYPES[t]]), ['inactive', '비활성'], ['all', '모두']];
    filterBtns.replaceChildren(...FILTERS.map(([v, label]) => h('button', {
      dataset: { v }, 'aria-pressed': String(v === filter), onclick: () => { filter = v; draw(); },
    }, label)));
    if (!TYPE_KEYS.includes(newType)) newType = TYPE_KEYS[0];
    typeIn.replaceChildren(...typeOptions(newType));
    const q = search.value.trim();
    const list = state.staff.filter((s) => {
      const active = s.active !== false;
      if (filter === 'active' && !active) return false;
      if (TYPE_KEYS.includes(filter) && (!active || s.type !== filter)) return false;
      if (filter === 'inactive' && active) return false;
      return !q || s.name.includes(q) || (s.memo || '').includes(q);
    });
    const act = state.staff.filter((s) => s.active !== false);
    countEl.textContent = act.length ? `재직 ${typeCountText(act)}, 모두 ${act.length}명` : '등록된 사람이 없습니다.';

    // 입력 중인 칸이 다시 그려져도 커서를 잃지 않게 한다
    const f = document.activeElement;
    const keep = f && f.dataset && f.dataset.sid ? { sid: f.dataset.sid, field: f.dataset.field, pos: f.selectionStart } : null;

    if (!state.staffReady) { put(tableBox, h('p.muted', '불러오는 중')); return; }
    if (!list.length) {
      put(tableBox, h('p.empty', state.staff.length ? '조건에 맞는 사람이 없습니다.' : '명단이 비어 있습니다. 위에서 한 명씩 추가하거나 엑셀 명단을 붙여넣으세요.'));
      return;
    }
    put(tableBox, h('table.tbl.staff-tbl',
      h('thead', h('tr', h('th', '이름'), h('th', '구분'), h('th', '비고'), h('th', '상태'), h('th', ''))),
      h('tbody', list.map((s) => {
        const active = s.active !== false;
        const save = async (patch) => {
          try { await store.updateStaff(s.id, patch); } catch (ex) { toast(friendlyError(ex), 'error'); }
        };
        return h('tr', { class: active ? '' : 'inactive' },
          h('td', h('input.cell', {
            value: s.name, dataset: { sid: s.id, field: 'name' }, 'aria-label': '이름',
            onchange: (e) => { const v = e.target.value.trim(); if (v && v !== s.name) save({ name: v }); else e.target.value = s.name; },
          })),
          h('td', typeSelect(s.type, (e) => save({ type: e.target.value }))),
          h('td', h('input.cell', {
            value: s.memo || '', dataset: { sid: s.id, field: 'memo' }, 'aria-label': '비고',
            onchange: (e) => save({ memo: e.target.value.trim() }),
          })),
          h('td', h('button.btn.small', {
            class: active ? '' : 'ghost',
            onclick: () => save({ active: !active }),
            title: active ? '퇴직, 휴직 등으로 체크 화면에서 숨깁니다' : '다시 체크 화면에 보입니다',
          }, active ? '재직' : '비활성')),
          h('td.num', h('button.btn.small.ghost', {
            onclick: async () => {
              const ok = await confirmBox({
                title: `${s.name}을(를) 명단에서 지울까요?`,
                body: '지나간 식사 기록은 남습니다. 퇴직이나 휴직이면 지우지 말고 비활성으로 두는 편이 낫습니다.',
                ok: '지우기', danger: true,
              });
              if (!ok) return;
              try { await store.deleteStaff(s.id); toast('지웠습니다.'); } catch (ex) { toast(friendlyError(ex), 'error'); }
            },
          }, '삭제')));
      }))));

    if (keep) {
      const again = tableBox.querySelector(`[data-sid="${keep.sid}"][data-field="${keep.field}"]`);
      if (again) { again.focus(); try { again.setSelectionRange(keep.pos, keep.pos); } catch { /* 무시 */ } }
    }
  }

  function openPaste() {
    let defType = TYPE_KEYS[0];
    const ta = h('textarea.paste', {
      rows: 10,
      placeholder: '엑셀에서 이름 열(필요하면 구분, 비고 열까지)을 복사해 붙여넣으세요.\n\n김가영\t교사\t국어\n박지현\t강사\n최영호\t직원\t행정실\n이수빈',
      oninput: preview,
    });
    const info = h('p.muted');
    const addBtn = h('button.btn.primary', { disabled: true, onclick: run }, '추가');
    const close = openModal(h('div',
      h('h2', '엑셀에서 붙여넣기'),
      h('p.modal-body', `한 줄에 한 사람씩 받습니다. 둘째 칸에 ${TYPE_KEYS.map((t) => TYPES[t]).join(', ')} 가운데 하나를 적으면 그 구분으로, 비어 있으면 아래 기본 구분으로 들어갑니다. 셋째 칸은 비고입니다.`),
      ta,
      h('label.inline', '구분이 없을 때 ', typeSelect(defType, (e) => { defType = e.target.value; preview(); })),
      info,
      h('div.modal-actions', h('button.btn.ghost', { onclick: () => close() }, '닫기'), addBtn)), { wide: true });
    ta.focus();

    function parse() {
      const existing = new Set(state.staff.map((s) => `${s.name}|${s.memo || ''}`));
      const rows = [];
      let dup = 0;
      for (const line of ta.value.split(/\r?\n/)) {
        const cells = line.split(/\t|,/).map((c) => c.trim());
        const name = cells[0];
        if (!name || /^(이름|성명)$/.test(name)) continue;
        const t = cells[1] || '';
        const kw = guessType(t);
        const type = kw || defType;
        const memo = cells[2] || (kw ? '' : t);
        const k = `${name}|${memo}`;
        if (existing.has(k)) { dup++; continue; }
        existing.add(k);
        rows.push({ name, type, memo });
      }
      return { rows, dup };
    }
    function preview() {
      const { rows, dup } = parse();
      info.textContent = rows.length
        ? `${typeCountText(rows)}을 추가합니다.${dup ? ` 이미 있는 ${dup}명은 건너뜁니다.` : ''}`
        : dup ? `모두 이미 있는 이름입니다(${dup}명).` : '';
      addBtn.disabled = !rows.length;
      addBtn.textContent = rows.length ? `${rows.length}명 추가` : '추가';
    }
    async function run() {
      const { rows } = parse();
      addBtn.disabled = true;
      try {
        // 보안 규칙의 문서 조회 한도 때문에 10명씩 나눠 보낸다
        const chunks = [];
        for (let i = 0; i < rows.length; i += 10) chunks.push(rows.slice(i, i + 10));
        await Promise.all(chunks.map((c) => store.addStaff(c)));
        toast(`${rows.length}명을 추가했습니다.`, 'ok');
        close();
      } catch (ex) { toast(friendlyError(ex), 'error'); addBtn.disabled = false; }
    }
  }

  draw();
  return { update: draw };
}

// ── 기간 집계 ─────────────────────────────────────────

const PERIOD_KEY = 'admin-period';

/** 이 창에서 마지막으로 고른 기간. 창을 새로 열면 기본 기간(지난달 21일~이번 달 20일)으로 시작한다. */
function savedPeriod() {
  try {
    const p = JSON.parse(sessionStorage.getItem(PERIOD_KEY));
    if (p && !periodError(p.from, p.to)) return { from: p.from, to: p.to };
  } catch { /* 없거나 깨진 값 */ }
  return defaultPeriod();
}

function periodError(from, to) {
  if (!isDateStr(from) || !isDateStr(to)) return '시작일과 끝나는 날을 모두 고르세요.';
  if (from > to) return '시작일이 끝나는 날보다 늦습니다. 날짜를 다시 고르세요.';
  if (daysBetween(from, to).length > PERIOD_MAX_DAYS) return `기간은 ${PERIOD_MAX_DAYS}일(석 달)까지 고를 수 있습니다.`;
  return '';
}

function sectionPeriod(el, { store, state }) {
  let { from, to } = savedPeriod();
  let meals = [];
  let loading = true;
  let problem = '';
  let seq = 0;
  let pickTimer = 0;
  const fromIn = h('input', { type: 'date', value: from, 'aria-label': '시작일', onchange: pick });
  const toIn = h('input', { type: 'date', value: to, 'aria-label': '끝나는 날', onchange: pick });
  const summary = h('div.a-summary');
  const tableBox = h('div.tbl-wrap.month-wrap');

  el.append(
    sectionHead('기간 집계',
      h('div.date-nav.period-nav',
        h('button.btn.ghost.icon', { 'aria-label': '한 달 앞 기간', title: '한 달 앞 기간', onclick: () => shift(-1) }, '‹'),
        fromIn, h('span.period-sep', '~'), toIn,
        h('button.btn.ghost.icon', { 'aria-label': '한 달 뒤 기간', title: '한 달 뒤 기간', onclick: () => shift(1) }, '›'),
        h('button.btn.ghost', {
          title: `지난달 ${PERIOD_DAY + 1}일 ~ 이번 달 ${PERIOD_DAY}일`,
          onclick: () => { const p = defaultPeriod(); setPeriod(p.from, p.to); },
        }, '기본 기간'),
        h('button.btn.ghost', { onclick: () => setPeriod(fromIn.value, toIn.value) }, '새로 고침')),
      h('button.btn', { onclick: doExcel }, '엑셀로 받기'),
      h('button.btn', { onclick: doPrint }, '서명부 인쇄')),
    summary,
    tableBox,
    h('p.muted.small', `처음에는 지난달 ${PERIOD_DAY + 1}일부터 이번 달 ${PERIOD_DAY}일까지 보여 줍니다. 시작일과 끝나는 날도 기간에 들어갑니다. ‹ ›를 누르면 기간이 한 달씩 옮겨 갑니다. 평일 가운데 급식 없는 날을 뺀 날짜를 보여 주고, 그 밖의 날에 기록이 있으면 그 날도 함께 나옵니다. 금액은 체크할 때의 구분과 설정의 단가로 계산합니다.`));

  function pick() {
    // 날짜를 자판으로 칠 때는 한 칸마다 바뀌므로 잠깐 기다렸다가 센다
    clearTimeout(pickTimer);
    pickTimer = setTimeout(() => setPeriod(fromIn.value, toIn.value), 400);
  }

  function shift(delta) { setPeriod(shiftMonthDate(from, delta), shiftMonthDate(to, delta)); }

  function setPeriod(f, t) {
    clearTimeout(pickTimer);
    fromIn.value = f;
    toIn.value = t;
    problem = periodError(f, t);
    if (problem) { seq += 1; loading = false; draw(); return; }
    from = f;
    to = t;
    try { sessionStorage.setItem(PERIOD_KEY, JSON.stringify({ from, to })); } catch { /* 저장 못 해도 화면은 그대로 */ }
    load();
  }

  async function load() {
    const my = ++seq;
    loading = true;
    draw();
    let got = [];
    try {
      got = await store.getMealsInRange(from, to);
    } catch (e) {
      toast(friendlyError(e), 'error');
    }
    if (my !== seq) return; // 그사이 기간을 또 바꿨다
    meals = got;
    loading = false;
    draw();
  }

  function model() { return buildPeriod(from, to, meals, state.staff, state.settings); }

  function draw() {
    if (problem) { put(summary); put(tableBox, h('p.empty', problem)); return; }
    if (loading) { put(tableBox, h('p.muted', '불러오는 중')); put(summary); return; }
    const md = model();
    const s = state.settings;
    put(summary,
      h('p.period', `${dateLabel(from, true)} ~ ${dateLabel(to, from.slice(0, 4) !== to.slice(0, 4))}`),
      ...md.typeKeys.filter((t) => TYPE_KEYS.includes(t) || md.totals[t].count).map((t) => h('p',
        h('span.type-dot', { dataset: { type: t } }, TYPES[t] || t),
        ` ${md.totals[t].people}명, ${md.totals[t].count}회, ${won(md.totals[t].amount)}`,
        h('span.muted', ` (1회 ${won(priceOf(s, t))})`))),
      h('p.total', `합계 ${md.totals.all.count}회, ${won(md.totals.all.amount)}`),
      (() => {
        const missing = TYPE_KEYS.filter((t) => TYPE_INFO[t].price == null);
        return missing.length
          ? h('p.muted.small', `${missing.map((t) => TYPES[t]).join(', ')} 단가가 비어 있어 0원으로 계산합니다. 설정의 구분과 단가에서 정하세요.`)
          : null;
      })());

    if (!md.rows.length) { put(tableBox, h('p.empty', '이 기간에는 기록이 없습니다.')); return; }
    const today = todayStr();
    put(tableBox, h('table.tbl.month-tbl',
      h('thead', h('tr',
        h('th.sticky', '이름'),
        md.days.map((d, i) => h('th.day', { class: (d === today ? 'today' : '') + (isWeekend(d) ? ' weekend' : '') },
          dayHeadText(md.days, i), h('small', dateLabel(d).slice(-2, -1)))),
        h('th.num', '횟수'), h('th.num', '금액'))),
      h('tbody', md.typeKeys.flatMap((t) => {
        const rows = md.rows.filter((r) => r.type === t);
        if (!rows.length) return [];
        return [
          h('tr.group', h('th.sticky', { colspan: 1 }, `${TYPES[t] || t} ${rows.length}명`), h('td', { colspan: md.days.length + 2 })),
          ...rows.map((r) => h('tr',
            h('th.sticky', r.name, r.memo ? h('span.memo', r.memo) : null, r.inactive ? h('span.memo', '비활성') : null),
            md.days.map((d) => {
              const m = r.byDate.get(d);
              return h('td.mark', { title: m ? `${timeStr(m.checkedAt)} ${m.by === 'admin' ? '관리자 추가' : ''}` : '' },
                m ? h('span', { class: m.by === 'admin' ? 'by-admin' : '' }, r.nByDate.get(d) > 1 ? String(r.nByDate.get(d)) : '○') : '');
            }),
            h('td.num', String(r.count)),
            h('td.num', won(r.amount)))),
        ];
      })),
      h('tfoot', h('tr',
        h('th.sticky', '날짜별 합계'),
        md.days.map((d) => h('td.num', String(md.perDay.get(d) || ''))),
        h('td.num', String(md.totals.all.count)),
        h('td.num', won(md.totals.all.amount))))));
  }

  function ready() {
    if (problem) { toast(problem, 'error'); return false; }
    if (loading) { toast('기록을 불러오는 중입니다. 잠시 뒤에 다시 누르세요.'); return false; }
    return true;
  }
  async function doExcel() {
    if (!ready()) return;
    try { await downloadPeriodXlsx(from, to, model(), meals, state.settings); } catch (e) { toast('엑셀 파일을 만들지 못했습니다. ' + (e.message || ''), 'error'); }
  }
  async function doPrint() {
    if (!ready()) return;
    let signs = {};
    if (meals.some((m) => m.signed)) {
      try { signs = await store.getSignsInRange(from, to); } catch (e) { toast(friendlyError(e), 'error'); }
    }
    printPeriod({ from, to, md: model(), settings: state.settings, signs });
  }

  load();
  return { update: draw, cleanup: () => { clearTimeout(pickTimer); seq += 1; } };
}

// ── 설정 ─────────────────────────────────────────────

// ── 갤탭 설정 안내(고정 글) ──────────────────────────

function sectionTablet(el) {
  const b = (t) => h('strong', t);
  const steps = (...items) => h('ol.steps', items.map((it) => h('li', ...[].concat(it))));
  const panel = (title, ...body) => h('section.panel.guide', h('h3', title), ...body);
  el.append(
    sectionHead('갤탭 설정'),
    h('p.muted.small', '급식실 갤럭시탭을 처음 놓을 때 한 번만 해 두면 됩니다. 메뉴 이름은 태블릿 버전마다 조금 다를 수 있습니다. 메뉴가 안 보이면 설정 맨 위 검색창에서 이름을 검색하세요.'),
    panel('1. 급식 화면을 앱으로 설치',
      steps(
        ['태블릿 크롬에서 이 사이트 주소를 엽니다.'],
        ['오른쪽 위 ', b('⋮'), '를 누르고 ', b('앱 설치'), ' 또는 ', b('홈 화면에 추가'), '를 누릅니다.'],
        ['홈 화면에 생긴 아이콘으로 열면 주소창 없이 전체 화면으로 뜹니다.'])),
    panel('2. 화면이 꺼지지 않게',
      h('p', '선생님들이 한동안 안 누르셔도 화면이 켜져 있어야 합니다. 충전기를 꽂아 두고 아래를 켜 두는 방법이 가장 확실합니다.'),
      steps(
        [b('설정 → 태블릿 정보 → 소프트웨어 정보'), '에서 ', b('빌드번호'), '를 7번 연속 누릅니다. "개발자 모드가 켜졌습니다"가 뜹니다.'],
        [b('설정'), ' 맨 아래에 새로 생긴 ', b('개발자 옵션'), '을 엽니다.'],
        [b('화면 켜짐 상태로 유지'), '를 켭니다. 충전 중에는 화면이 꺼지지 않습니다.'],
        ['급식실에서는 태블릿에 충전기를 꽂아 둡니다.']),
      h('p.muted.small', '절전 모드는 꺼 두세요(화면 위에서 쓸어내려 확인). 체크 화면은 열려 있는 동안 스스로도 화면을 켜 두려고 하지만, 절전 모드에서는 그렇게 할 수 없습니다.')),
    panel('3. 급식 화면 고정(다른 앱으로 못 나가게)',
      steps(
        [b('설정 → 보안 및 개인정보 보호 → 기타 보안 설정 → 앱 고정'), '을 켭니다. 아래 ', b('고정 해제 전 PIN 확인'), '도 켜 두세요.'],
        ['급식 앱을 연 상태에서 화면 아래 ', b('최근 앱 버튼'), '(세 줄 모양)을 누릅니다.'],
        ['급식 앱 카드 위쪽의 아이콘을 누르고 ', b('이 앱 고정'), '을 고릅니다.']),
      h('p', b('고정 푸는 법: '), '화면 아래 ', b('최근 앱 버튼과 뒤로 버튼을 함께 길게'), ' 누른 뒤 PIN을 넣습니다.'),
      h('p.muted.small', '화면을 쓸어 올리는 방식(제스처)이면 아래에서 위로 쓸어 올린 채 잠깐 멈춥니다. 버튼 방식이 편하니 설정 → 디스플레이 → 내비게이션 바 → 버튼으로 바꿔 두면 좋습니다.')),
    panel('확인하는 법',
      h('p', '체크 화면을 열어 두고 15분쯤 손대지 않고 둡니다. 화면이 그대로 켜져 있고, 홈 버튼을 눌러도 다른 화면으로 나가지 않으면 됩니다.')));
}

function sectionSettings(el, { store, state, user }) {
  const titleIn = h('input', { type: 'text' });
  const signIn = h('input', { type: 'checkbox' });
  let dirty = false;
  const markDirty = () => { dirty = true; saveBtn.disabled = false; };
  titleIn.addEventListener('input', markDirty);
  signIn.addEventListener('change', markDirty);
  const saveBtn = h('button.btn.primary', {
    disabled: true,
    onclick: async () => {
      if (!state.settingsReady) { toast('설정을 아직 불러오는 중입니다. 잠시 뒤에 다시 누르세요.', 'error'); return; }
      try {
        await store.saveSettings({
          title: titleIn.value.trim() || '교직원 급식',
          signRequired: signIn.checked,
        });
        dirty = false;
        saveBtn.disabled = true;
        toast('설정을 저장했습니다.', 'ok');
      } catch (e) { toast(friendlyError(e), 'error'); }
    },
  }, '설정 저장');

  // ── 재미 요소(체크 화면에서 기록한 뒤 칠판에 잠깐 뜨는 쪽지·놀이·기록) ──
  const funOn = h('input', { type: 'checkbox' });
  const funCookie = h('input', { type: 'checkbox' });
  const funGame = h('input', { type: 'checkbox' });
  const funRecord = h('input', { type: 'checkbox' });
  const eventsIn = h('textarea.events-in', {
    rows: 6, maxlength: 4000, spellcheck: false, 'aria-label': '학사일정',
    placeholder: '12-24 방학식\n12-15~12-19 기말고사\n2027-03-02 개학',
  });
  const funToday = h('span');
  const eventsToday = h('p.muted.small');
  let funDirty = false;
  const funParts = [funCookie, funGame, funRecord];
  const syncFunParts = () => funParts.forEach((x) => { x.disabled = !funOn.checked; });
  const markFun = () => { funDirty = true; funSave.disabled = false; syncFunParts(); showEventsToday(); };
  [funOn, ...funParts].forEach((x) => x.addEventListener('change', markFun));
  eventsIn.addEventListener('input', markFun);
  function showEventsToday() {
    const names = eventsOn(todayStr(), eventsIn.value);
    eventsToday.textContent = names.length ? `오늘 ${dateLabel(todayStr())} 일정: ${names.join(', ')}` : '오늘 날짜에 맞는 일정이 없습니다.';
  }
  const funSave = h('button.btn.primary', {
    disabled: true,
    onclick: async () => {
      if (!state.settingsReady) { toast('설정을 아직 불러오는 중입니다. 잠시 뒤에 다시 누르세요.', 'error'); return; }
      try {
        await store.saveSettings({
          fun: { on: funOn.checked, cookie: funCookie.checked, game: funGame.checked, record: funRecord.checked },
          schoolEvents: eventsIn.value.trim(),
        });
        funDirty = false;
        funSave.disabled = true;
        toast('재미 요소 설정을 저장했습니다. 체크 화면에 바로 반영됩니다.', 'ok');
      } catch (e) { toast(friendlyError(e), 'error'); }
    },
  }, '재미 요소 저장');

  const dayIn = h('input', { type: 'date', 'aria-label': '급식 없는 날' });
  const fromIn = h('input', { type: 'date', 'aria-label': '시작일' });
  const toIn = h('input', { type: 'date', 'aria-label': '끝나는 날' });
  const daysBox = h('div.chips');
  const usersBox = h('div');

  // ── 구분(탭) 편집 ──
  let draft = [];
  let typesDirty = false;
  const typesBox = h('div');
  const typesSave = h('button.btn.primary', { disabled: true, onclick: saveTypes }, '구분 저장');
  const typesUndo = h('button.btn.ghost', {
    disabled: true,
    onclick: () => { typesDirty = false; resetDraft(); },
  }, '되돌리기');
  const markTypes = () => { typesDirty = true; typesSave.disabled = false; typesUndo.disabled = false; };

  function resetDraft() {
    draft = normalizeTypes(state.settings).map((t) => ({ ...t }));
    typesSave.disabled = true; typesUndo.disabled = true;
    drawTypes();
  }

  function drawTypes() {
    const live = draft.filter((t) => !t.removed);
    const counts = {};
    for (const s of state.staff) if (s.active !== false) counts[s.type] = (counts[s.type] || 0) + 1;
    const move = (t, dir) => {
      const i = live.indexOf(t);
      const j = i + dir;
      if (j < 0 || j >= live.length) return;
      const a = draft.indexOf(live[i]);
      const b = draft.indexOf(live[j]);
      [draft[a], draft[b]] = [draft[b], draft[a]];
      markTypes(); drawTypes();
    };
    put(typesBox, h('table.tbl.types-tbl',
      h('thead', h('tr', h('th', '순서'), h('th', '탭 이름'), h('th', '색'), h('th', '1회 단가(원)'), h('th', '명단 없이 이름 적기'), h('th.num', '재직'), h('th', ''))),
      h('tbody', live.map((t, i) => {
        const sw = h('span.swatch', { style: { background: colorOf(t.color).c } });
        return h('tr',
          h('td.order',
            h('button.btn.small.ghost', { type: 'button', disabled: i === 0, 'aria-label': `${t.label} 위로`, onclick: () => move(t, -1) }, '↑'),
            h('button.btn.small.ghost', { type: 'button', disabled: i === live.length - 1, 'aria-label': `${t.label} 아래로`, onclick: () => move(t, 1) }, '↓')),
          h('td', h('input.cell', {
            value: t.label, maxlength: 12, 'aria-label': '탭 이름',
            oninput: (e) => { t.label = e.target.value.trim(); markTypes(); },
          })),
          h('td.color', sw, h('select', {
            'aria-label': `${t.label} 색`,
            onchange: (e) => { t.color = e.target.value; sw.style.background = colorOf(t.color).c; markTypes(); },
          }, TYPE_COLORS.map((c) => h('option', { value: c.key, selected: c.key === t.color }, c.label)))),
          h('td', h('input.cell.price', {
            type: 'number', min: 0, step: 10, inputmode: 'numeric', 'aria-label': `${t.label} 1회 단가`,
            value: t.price == null ? '' : String(t.price),
            placeholder: '단가 입력',
            oninput: (e) => { t.price = e.target.value === '' ? null : Number(e.target.value) || 0; markTypes(); },
          })),
          h('td', h('label.check.inline', h('input', {
            type: 'checkbox', checked: t.walkIn,
            onchange: (e) => { t.walkIn = e.target.checked; markTypes(); },
          }), h('span', '이름 적기'))),
          h('td.num', `${counts[t.id] || 0}명`),
          h('td.num', h('button.btn.small.ghost', {
            type: 'button',
            onclick: async () => {
              const n = state.staff.filter((s) => s.type === t.id).length;
              if (n) { toast(`${t.label} 구분에 ${n}명이 있습니다. 명단에서 다른 구분으로 바꾼 뒤 지우세요.`, 'error', 5000); return; }
              if (live.length <= 1) { toast('구분은 하나 이상 있어야 합니다.', 'error'); return; }
              const ok = await confirmBox({
                title: `${t.label} 탭을 지울까요?`,
                body: '체크 화면에서 이 탭이 사라집니다. 이미 남은 식사 기록은 그대로 집계됩니다. 구분 저장을 눌러야 반영됩니다.',
                ok: '지우기', danger: true,
              });
              if (!ok) return;
              t.removed = true;
              markTypes(); drawTypes();
            },
          }, '지우기')));
      }))));
  }

  function addType() {
    const used = new Set(draft.filter((t) => !t.removed).map((t) => t.color));
    const color = (TYPE_COLORS.find((c) => !used.has(c.key)) || TYPE_COLORS[TYPE_COLORS.length - 1]).key;
    draft.push({ id: 't' + Date.now().toString(36), label: '새 구분', color, price: null, walkIn: false, removed: false });
    markTypes(); drawTypes();
    const inputs = typesBox.querySelectorAll('input.cell:not(.price)');
    const last = inputs[inputs.length - 1];
    if (last) { last.focus(); last.select(); }
  }

  async function saveTypes() {
    if (!state.settingsReady) { toast('설정을 아직 불러오는 중입니다. 잠시 뒤에 다시 누르세요.', 'error'); return; }
    const live = draft.filter((t) => !t.removed);
    if (live.some((t) => !t.label)) { toast('탭 이름이 빈 구분이 있습니다.', 'error'); return; }
    const labels = live.map((t) => t.label);
    if (new Set(labels).size !== labels.length) { toast('탭 이름이 겹칩니다. 서로 다르게 지어 주세요.', 'error'); return; }
    // 저장된 적 없는 구분을 지웠으면 아예 뺀다
    const saved = new Set(normalizeTypes(state.settings).map((t) => t.id));
    const types = draft.filter((t) => !t.removed || saved.has(t.id))
      .map(({ id, label, color, price, walkIn, removed }) => ({ id, label, color, price: price == null ? null : price, walkIn, removed }));
    typesSave.disabled = true;
    try {
      await store.saveSettings({ types });
      typesDirty = false;
      toast('구분을 저장했습니다. 체크 화면에 바로 반영됩니다.', 'ok');
    } catch (e) { toast(friendlyError(e), 'error'); typesSave.disabled = false; }
  }

  // ── 계정 ──
  let role = 'admin';
  const idIn = h('input', { type: 'text', autocapitalize: 'off', spellcheck: false, required: true, 'aria-label': '아이디' });
  const pwIn = h('input', { type: 'password', placeholder: '비밀번호 6자 이상', autocomplete: 'new-password', minlength: 6, 'aria-label': '비밀번호' });
  const createBtn = h('button.btn.primary', { type: 'submit' });
  const roleSeg = h('div.seg', { role: 'group', 'aria-label': '만들 계정' });
  function drawRole() {
    roleSeg.replaceChildren(...[['admin', '관리자'], ['kiosk', '체크 태블릿']].map(([v, label]) => h('button', {
      type: 'button', 'aria-pressed': String(v === role), onclick: () => { role = v; drawRole(); },
    }, label)));
    idIn.placeholder = role === 'admin' ? '아이디 (예: admin2) 또는 이메일' : '아이디 (예: tablet1)';
    createBtn.textContent = role === 'admin' ? '관리자 추가' : '태블릿 계정 추가';
  }
  drawRole();

  el.append(
    sectionHead('설정'),
    h('section.panel',
      h('div.panel-head',
        h('h3', '구분(체크 화면의 탭)과 단가'),
        h('button.btn.small', { onclick: addType }, '구분 추가')),
      h('p.muted.small', '탭 이름, 순서, 색, 1회 단가를 바꿀 수 있습니다. 단가는 탭마다 따로 정하고, 비워 둔 탭은 0원으로 계산합니다. "이름 적기"를 켠 탭에는 명단에 없는 사람(1일 식권을 산 외부인 등)이 이름을 적고 기록하는 버튼이 생깁니다. 사람마다 구분을 바꾸려면 명단 화면의 구분 칸을 바꾸세요.'),
      h('div.tbl-wrap', typesBox),
      h('div.panel-foot', typesUndo, typesSave)),

    h('section.panel.form-grid',
      h('h3', '체크 화면'),
      h('label.field', h('span.field-label', '체크 화면 제목'), titleIn),
      h('label.check', signIn, h('span', '이름을 누른 뒤 화면에 서명 받기'),
        h('span.field-hint', '급식비 정산에 자필 서명이 필요할 때만 켜세요. 행정실에서 전자 서명을 인정하는지 먼저 확인하세요. 서명은 서명부 인쇄에 들어갑니다.')),
      h('div', saveBtn)),

    h('section.panel.form-grid',
      h('h3', '체크 화면 재미 요소'),
      h('p.muted.small', '이름을 누르면 기록은 그대로 되고, 칠판 자리에 몇 초 동안 쪽지나 놀이가 떴다가 사라집니다. 다음 사람이 이름을 누르면 바로 바뀌어 줄이 밀리지 않습니다. 날마다 나오는 종류가 바뀌고, 꽝은 없습니다. 문구와 놀이는 태블릿 안에 들어 있어 인터넷이 끊겨도 나옵니다. 놀이 점수와 투표, 반찬 도감은 그 태블릿에만 남습니다.'),
      h('p.muted.small', '오늘 체크 화면: ', funToday),
      h('label.check', funOn, h('span', '재미 요소 보이기'),
        h('span.field-hint', '끄면 체크 화면이 예전처럼 도장만 찍힙니다.')),
      h('label.check', funCookie, h('span', '포춘쿠키 쪽지'),
        h('span.field-hint', '요일, 달, 기념일, 아래 학사일정에 맞춘 응원과 운세 한 줄. 같은 사람에게는 같은 문구가 한동안 다시 나오지 않습니다.')),
      h('label.check', funGame, h('span', '놀이'),
        h('span.field-hint', '밸런스 게임(둘 중 하나를 고르면 오늘의 비율이 나옴), 5초 도전, 친구 찾기(섞은 밥그릇 셋 가운데 친구가 든 그릇 고르기), 친구 잡기(6초 동안 고개 내민 친구 누르기), 밥알이 키우기(이름을 누를 때마다 한 숟갈 먹고 자라며 선물 8개를 받고 반찬 친구들이 놀러 옴, 날마다 새로 시작), 반찬 도감, 가위바위보. 끄면 화면 아래 밥알이도 자라지 않습니다.')),
      h('label.check', funRecord, h('span', '기록과 달성 축하'),
        h('span.field-hint', '급식 5번마다 새 반찬 친구를 만나는 친구 모으기(모두 12명, 만나는 차례는 사람마다 다름), 이번 달 몇 번째 급식인지, 연속 급식, 오늘 첫 손님, 100번째·777번째·1004번째 급식 같은 달성 축하. 인터넷이 될 때 하루 한 번 서버 기록으로 횟수를 맞춥니다.')),
      h('label.field', h('span.field-label', '학사일정 (한 줄에 하나)'), eventsIn,
        h('span.field-hint', '날짜와 일정 이름을 적으면 그날 쪽지가 일정에 맞춰 나옵니다. 기간은 물결표(~)로 적습니다. 해를 빼면 해마다 그 날짜에 나옵니다. 시험, 방학식, 개학, 졸업, 축제, 체험학습, 연수 같은 말이 들어가면 그에 맞는 문구를 씁니다. 방학처럼 급식이 없는 날은 아래 "급식 없는 날"에 넣으면 그 전날과 다시 시작하는 날에 알맞은 쪽지가 나옵니다.')),
      eventsToday,
      h('div', funSave)),

    h('section.panel',
      h('h3', '급식 없는 날'),
      h('p.muted.small', '주말은 집계에서 자동으로 빠집니다. 방학, 재량휴업일, 시험 기간처럼 평일인데 급식이 없는 날을 넣으세요.'),
      h('div.add-row',
        dayIn, h('button.btn', { onclick: () => { if (dayIn.value) addDays([dayIn.value]); dayIn.value = ''; } }, '하루 추가')),
      h('div.add-row',
        fromIn, h('span', '부터'), toIn, h('span', '까지'),
        h('button.btn', {
          onclick: () => {
            if (!fromIn.value || !toIn.value || fromIn.value > toIn.value) { toast('시작일과 끝나는 날을 확인하세요.', 'error'); return; }
            const out = [];
            for (let d = fromIn.value; d <= toIn.value && out.length < 400; d = shiftDate(d, 1)) if (!isWeekend(d)) out.push(d);
            addDays(out);
            fromIn.value = ''; toIn.value = '';
          },
        }, '평일 모두 추가')),
      daysBox),

    h('section.panel',
      h('h3', '계정 (관리자, 체크 태블릿)'),
      h('p.muted.small', '관리자는 이 관리 화면을 씁니다. 체크 태블릿은 체크 화면만 열 수 있습니다. 아이디는 이메일이 아니어도 되고, 로그인할 때 그 아이디만 적으면 됩니다.'),
      roleSeg,
      h('form.add-row', {
        onsubmit: async (e) => {
          e.preventDefault();
          const id = idIn.value.trim().toLowerCase();
          if (!id) return;
          if (!id.includes('@') && !/^[a-z0-9][a-z0-9._-]{1,29}$/.test(id)) {
            toast('아이디는 영문 소문자, 숫자, 점(.), 밑줄(_), 하이픈(-)으로 2~30자를 쓰세요.', 'error', 5000); return;
          }
          if (pwIn.value && pwIn.value.length < 6) { toast('비밀번호는 6자 이상이어야 합니다.', 'error'); return; }
          if (!pwIn.value && !id.includes('@')) { toast('아이디로 만드는 계정은 비밀번호가 필요합니다.', 'error'); return; }
          try {
            const r = await store.addUser(id, pwIn.value, role);
            toast(r.existed ? `${displayId(r.email)}는 이미 있는 로그인이라 권한만 주었습니다. 원래 비밀번호로 로그인합니다.` : `${displayId(r.email)} 계정을 만들었습니다.`, 'ok', 5000);
            idIn.value = ''; pwIn.value = '';
            loadUsers();
          } catch (ex) { toast(friendlyError(ex), 'error', 5000); }
        },
      }, idIn, pwIn, createBtn),
      h('p.muted.small', '아이디로 만든 계정은 비밀번호 재설정 메일을 받을 수 없습니다. 비밀번호를 잊으면 권한을 빼고 새 아이디로 다시 만드세요. 이미 이 앱에 로그인해 본 이메일 계정에 권한만 주려면 비밀번호 칸을 비워 두세요.'),
      usersBox),

    h('section.panel',
      h('h3', '태블릿 준비'),
      h('ol.steps',
        h('li', '급식실 태블릿의 브라우저(크롬, 사파리)에서 ', h('strong', `${location.host}/kiosk`), ' 주소를 엽니다.'),
        h('li', '위에서 만든 체크 태블릿 아이디로 로그인합니다. 한 번 로그인하면 계속 유지됩니다.'),
        h('li', '브라우저 메뉴의 "홈 화면에 추가"를 누르면 앱처럼 전체 화면으로 열립니다.'),
        h('li', '화면이 꺼지지 않게 태블릿 자동 잠금 시간도 늘려 두세요.'),
        h('li', '체크 화면에는 메뉴 버튼이 없습니다. 관리 화면과 태블릿 로그아웃은 주소 끝에 ', h('strong', '/admin'), '을 붙여 열고 비밀번호를 한 번 더 넣습니다. 15분 동안 손대지 않으면 다시 잠깁니다.'),
        h('li', '태블릿 브라우저가 비밀번호를 저장할지 물으면 "저장 안 함"을 누르세요. 저장해 두면 다른 사람이 관리 화면을 열 수 있습니다.'))));

  // 저장된 목록을 읽기 전에 저장하면 이미 넣어 둔 날짜가 지워지므로 막는다
  async function addDays(list) {
    if (!state.settingsReady) { toast('설정을 아직 불러오는 중입니다. 잠시 뒤에 다시 누르세요.', 'error'); return; }
    const cur = new Set(state.settings.noMealDays || []);
    list.forEach((d) => cur.add(d));
    try { await store.saveSettings({ noMealDays: [...cur].sort() }); toast(`${list.length}일을 넣었습니다.`, 'ok'); } catch (e) { toast(friendlyError(e), 'error'); }
  }
  async function removeDay(d) {
    if (!state.settingsReady) { toast('설정을 아직 불러오는 중입니다. 잠시 뒤에 다시 누르세요.', 'error'); return; }
    const cur = (state.settings.noMealDays || []).filter((x) => x !== d);
    try { await store.saveSettings({ noMealDays: cur }); } catch (e) { toast(friendlyError(e), 'error'); }
  }

  async function loadUsers() {
    let users = [];
    try { users = await store.listUsers(); } catch (e) { put(usersBox, h('p.form-error', friendlyError(e))); return; }
    let owner = null;
    try { owner = await store.getOwner(); } catch { /* 못 읽으면 주인 표시만 빠진다 */ }
    users.sort((a, b) => (a.role === b.role ? a.email.localeCompare(b.email) : a.role === 'admin' ? -1 : 1));
    put(usersBox, h('table.tbl',
      h('thead', h('tr', h('th', '아이디'), h('th', '역할'), h('th', ''))),
      h('tbody', users.map((u) => h('tr',
        h('td', displayId(u.email), u.email === owner ? h('span.memo', '주인') : null, u.email === user.email ? h('span.memo', '나') : null),
        h('td', u.role === 'admin' ? '관리자' : '체크 태블릿'),
        // 주인 계정과 내 계정은 권한 빼기 버튼을 두지 않는다
        h('td.num', u.email === user.email || u.email === owner ? null : h('button.btn.small.ghost', {
          onclick: async () => {
            const ok = await confirmBox({
              title: `${displayId(u.email)} 권한을 뺄까요?`,
              body: '이 계정으로는 더 이상 명단을 보거나 체크할 수 없습니다. 태블릿을 잃어버렸을 때도 이렇게 막으세요.',
              ok: '권한 빼기', danger: true,
            });
            if (!ok) return;
            try { await store.removeUser(u.email); toast('권한을 뺐습니다.'); loadUsers(); } catch (e) { toast(friendlyError(e), 'error'); }
          },
        }, '권한 빼기')))))));
  }

  function fill() {
    const s = state.settings;
    if (!dirty) {
      titleIn.value = s.title || '';
      signIn.checked = !!s.signRequired;
    }
    if (!funDirty) {
      const f = funConfig(s);
      const saved = s.fun || {};
      funOn.checked = f.on;
      funCookie.checked = saved.cookie !== false;
      funGame.checked = saved.game !== false;
      funRecord.checked = saved.record !== false;
      eventsIn.value = s.schoolEvents || '';
      syncFunParts();
      showEventsToday();
    }
    put(funToday, dayTag(todayStr(), s) || '재미 요소 꺼짐');
    if (!typesDirty) resetDraft(); else drawTypes();
    const days = (s.noMealDays || []).slice().sort();
    const from = todayStr().slice(0, 7);
    const upcoming = days.filter((d) => d >= `${from}-01`);
    const past = days.length - upcoming.length;
    put(daysBox, 
      upcoming.length ? null : h('p.muted.small', '이번 달부터 정해진 날이 없습니다.'),
      ...upcoming.map((d) => h('span.chip', dateLabel(d, d.slice(0, 4) !== todayStr().slice(0, 4)),
        h('button', { 'aria-label': `${d} 빼기`, onclick: () => removeDay(d) }, '×'))),
      past ? h('p.muted.small', `지난달 이전 ${past}일은 집계에 계속 반영되고 여기서는 숨깁니다.`) : null);
  }

  fill();
  loadUsers();
  return { update: fill };
}
