// 관리 화면: 오늘 현황, 명단, 월별 집계, 설정
import {
  h, put, todayStr, timeStr, dateLabel, monthStr, shiftMonth, shiftDate, TYPES, TYPE_KEYS, byName,
  toast, confirmBox, openModal, friendlyError, won, displayId, isWeekend,
} from './util.js';
import { buildMonth, priceOf } from './month.js';
import { printDaily, printMonthly } from './print.js';
import { downloadMonthXlsx } from './export.js';

const SECTIONS = [
  { key: 'today', label: '오늘 현황', render: sectionToday },
  { key: 'staff', label: '명단', render: sectionStaff },
  { key: 'month', label: '월별 집계', render: sectionMonth },
  { key: 'settings', label: '설정', render: sectionSettings },
];

export function renderAdmin(root, ctx) {
  const { store, user, go } = ctx;
  const state = { staff: [], settings: {}, staffReady: false };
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
        h('button.btn.primary', { onclick: () => go('#kiosk') }, '체크 화면 열기'),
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

function typeSelect(value, onchange) {
  return h('select', { onchange }, TYPE_KEYS.map((t) => h('option', { value: t, selected: t === value }, TYPES[t])));
}

// ── 오늘 현황 ─────────────────────────────────────────

function sectionToday(el, { store, state }) {
  let date = todayStr();
  let meals = [];
  let loaded = false;
  let unsub = () => {};
  let filter = 'all';

  const dateInput = h('input', { type: 'date', value: date, onchange: () => { if (dateInput.value) setDate(dateInput.value); } });
  const summary = h('p.a-summary');
  const ateBox = h('div');
  const restBox = h('div');
  const search = h('input', { type: 'search', placeholder: '이름 찾기', 'aria-label': '이름 찾기', oninput: draw });
  const filterBtns = h('div.seg', ['all', ...TYPE_KEYS].map((t) => h('button', {
    dataset: { v: t }, onclick: () => { filter = t; draw(); },
  }, t === 'all' ? '전체' : TYPES[t])));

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
        h('h3', '아직 체크하지 않은 사람'),
        h('p.muted.small', '빠뜨린 사람은 추가를 누르면 기록됩니다.'),
        h('div.panel-tools', filterBtns, search),
        restBox)));

  function setDate(d) {
    date = d;
    dateInput.value = d;
    loaded = false;
    unsub();
    unsub = store.watchMealsByDate(date, (list) => { meals = list; loaded = true; draw(); });
    draw();
  }

  function draw() {
    const s = state.settings;
    const byType = (t) => meals.filter((m) => m.type === t).length;
    const noMeal = (s.noMealDays || []).includes(date);
    put(summary, 
      h('strong', dateLabel(date, true)),
      ` 교사 ${byType('teacher')}명, 강사 ${byType('lecturer')}명, 모두 ${meals.length}명이 먹었습니다.`,
      noMeal ? h('span.tag.warn', '급식 없는 날로 설정됨') : null,
      isWeekend(date) ? h('span.tag', '주말') : null);

    const sorted = meals.slice().sort((a, b) => a.checkedAt - b.checkedAt);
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
              const ok = await confirmBox({ title: `${m.name} 기록을 지울까요?`, body: `${dateLabel(date)} ${timeStr(m.checkedAt)} 기록입니다.`, ok: '지우기', danger: true });
              if (!ok) return;
              try { await store.cancelMeal(m); toast('기록을 지웠습니다.'); } catch (e) { toast(friendlyError(e), 'error'); }
            },
          }, '삭제')))))));

    filterBtns.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === filter)));
    const ateIds = new Set(meals.map((m) => m.staffId));
    const q = search.value.trim();
    const rest = state.staff.filter((p) => p.active !== false && !ateIds.has(p.id)
      && (filter === 'all' || p.type === filter) && (!q || p.name.includes(q)));
    put(restBox, !state.staffReady ? h('p.muted', '불러오는 중') : rest.length === 0
      ? h('p.empty', q ? '찾는 이름이 없습니다.' : '모두 체크했습니다.')
      : h('ul.rest-list', rest.map((p) => h('li',
        h('span', p.name, p.memo ? h('span.memo', p.memo) : null, h('span.type-dot', { dataset: { type: p.type } }, TYPES[p.type])),
        h('button.btn.small', {
          onclick: async (e) => {
            e.currentTarget.disabled = true;
            const { done } = store.checkIn({ date, staff: p, by: 'admin' });
            try { await done; toast(`${p.name} 추가했습니다.`, 'ok'); } catch (ex) { toast(friendlyError(ex), 'error'); }
          },
        }, '추가')))));
  }

  async function doPrint() {
    let signs = {};
    if (meals.some((m) => m.signed)) {
      try { signs = await store.getSignsInRange(date, date); } catch (e) { toast(friendlyError(e), 'error'); }
    }
    printDaily({ date, meals, settings: state.settings, signs });
  }

  setDate(date);
  return { update: draw, cleanup: () => unsub() };
}

// ── 명단 ─────────────────────────────────────────────

function sectionStaff(el, { store, state }) {
  let filter = 'active';
  const nameIn = h('input', { type: 'text', placeholder: '이름', required: true, 'aria-label': '이름' });
  let newType = 'teacher';
  const typeIn = typeSelect(newType, (e) => { newType = e.target.value; });
  const memoIn = h('input', { type: 'text', placeholder: '비고 (과목 등, 같은 이름 구분용)', 'aria-label': '비고' });
  const search = h('input', { type: 'search', placeholder: '이름 찾기', 'aria-label': '이름 찾기', oninput: draw });
  const countEl = h('p.muted');
  const tableBox = h('div.tbl-wrap');
  const FILTERS = [['active', '재직 전체'], ['teacher', '교사'], ['lecturer', '강사'], ['inactive', '비활성'], ['all', '모두']];
  const filterBtns = h('div.seg', FILTERS.map(([v, label]) => h('button', { dataset: { v }, onclick: () => { filter = v; draw(); } }, label)));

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
    filterBtns.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === filter)));
    const q = search.value.trim();
    const list = state.staff.filter((s) => {
      const active = s.active !== false;
      if (filter === 'active' && !active) return false;
      if ((filter === 'teacher' || filter === 'lecturer') && (!active || s.type !== filter)) return false;
      if (filter === 'inactive' && active) return false;
      return !q || s.name.includes(q) || (s.memo || '').includes(q);
    });
    const act = state.staff.filter((s) => s.active !== false);
    countEl.textContent = `재직 교사 ${act.filter((s) => s.type === 'teacher').length}명, 강사 ${act.filter((s) => s.type === 'lecturer').length}명`;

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
    let defType = 'teacher';
    const ta = h('textarea.paste', {
      rows: 10,
      placeholder: '엑셀에서 이름 열(필요하면 구분, 비고 열까지)을 복사해 붙여넣으세요.\n\n김가영\t교사\t국어\n박지현\t강사\n이수빈',
      oninput: preview,
    });
    const info = h('p.muted');
    const addBtn = h('button.btn.primary', { disabled: true, onclick: run }, '추가');
    const close = openModal(h('div',
      h('h2', '엑셀에서 붙여넣기'),
      h('p.modal-body', '한 줄에 한 사람씩 받습니다. 둘째 칸에 교사나 강사를 적으면 그 구분으로, 비어 있으면 아래 기본 구분으로 들어갑니다. 셋째 칸은 비고입니다.'),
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
        const type = /강사/.test(t) ? 'lecturer' : /교사|교원|선생/.test(t) ? 'teacher' : defType;
        const memo = /강사|교사|교원|선생/.test(t) && !cells[2] ? '' : (cells[2] || (/강사|교사|교원|선생/.test(t) ? '' : t));
        const k = `${name}|${memo}`;
        if (existing.has(k)) { dup++; continue; }
        existing.add(k);
        rows.push({ name, type, memo });
      }
      return { rows, dup };
    }
    function preview() {
      const { rows, dup } = parse();
      const tc = rows.filter((r) => r.type === 'teacher').length;
      info.textContent = rows.length
        ? `교사 ${tc}명, 강사 ${rows.length - tc}명을 추가합니다.${dup ? ` 이미 있는 ${dup}명은 건너뜁니다.` : ''}`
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

// ── 월별 집계 ─────────────────────────────────────────

function sectionMonth(el, { store, state }) {
  let ym = monthStr();
  let meals = [];
  let loading = true;
  const label = h('strong.month-label');
  const summary = h('div.a-summary');
  const tableBox = h('div.tbl-wrap.month-wrap');

  el.append(
    sectionHead('월별 집계',
      h('div.date-nav',
        h('button.btn.ghost.icon', { 'aria-label': '이전 달', onclick: () => setMonth(shiftMonth(ym, -1)) }, '‹'),
        label,
        h('button.btn.ghost.icon', { 'aria-label': '다음 달', onclick: () => setMonth(shiftMonth(ym, 1)) }, '›'),
        h('button.btn.ghost', { onclick: () => load() }, '새로 고침')),
      h('button.btn', { onclick: doExcel }, '엑셀로 받기'),
      h('button.btn', { onclick: doPrint }, '서명부 인쇄')),
    summary,
    tableBox,
    h('p.muted.small', '평일 가운데 급식 없는 날을 뺀 날짜를 보여 줍니다. 그 밖의 날에 기록이 있으면 그 날도 함께 나옵니다. 금액은 체크할 때의 구분과 설정의 단가로 계산합니다.'));

  function setMonth(v) { ym = v; load(); }

  async function load() {
    const [y, m] = ym.split('-');
    label.textContent = `${y}년 ${Number(m)}월`;
    loading = true;
    draw();
    try {
      meals = await store.getMealsInRange(`${ym}-01`, `${ym}-31`);
    } catch (e) {
      meals = [];
      toast(friendlyError(e), 'error');
    }
    loading = false;
    draw();
  }

  function model() { return buildMonth(ym, meals, state.staff, state.settings); }

  function draw() {
    if (loading) { put(tableBox, h('p.muted', '불러오는 중')); put(summary); return; }
    const md = model();
    const s = state.settings;
    put(summary, 
      ...TYPE_KEYS.map((t) => h('p',
        h('span.type-dot', { dataset: { type: t } }, TYPES[t]),
        ` ${md.totals[t].people}명, ${md.totals[t].count}회, ${won(md.totals[t].amount)}`,
        h('span.muted', ` (1회 ${won(priceOf(s, t))})`))),
      h('p.total', `합계 ${md.totals.all.count}회, ${won(md.totals.all.amount)}`),
      !s.priceTeacher ? h('p.muted.small', '단가를 넣으면 금액이 계산됩니다. 설정에서 정하세요.') : null);

    if (!md.rows.length) { put(tableBox, h('p.empty', '이 달에는 기록이 없습니다.')); return; }
    const today = todayStr();
    put(tableBox, h('table.tbl.month-tbl',
      h('thead', h('tr',
        h('th.sticky', '이름'),
        md.days.map((d) => h('th.day', { class: (d === today ? 'today' : '') + (isWeekend(d) ? ' weekend' : '') },
          String(Number(d.slice(8))), h('small', dateLabel(d).slice(-2, -1)))),
        h('th.num', '횟수'), h('th.num', '금액'))),
      h('tbody', TYPE_KEYS.flatMap((t) => {
        const rows = md.rows.filter((r) => r.type === t);
        if (!rows.length) return [];
        return [
          h('tr.group', h('th.sticky', { colspan: 1 }, `${TYPES[t]} ${rows.length}명`), h('td', { colspan: md.days.length + 2 })),
          ...rows.map((r) => h('tr',
            h('th.sticky', r.name, r.memo ? h('span.memo', r.memo) : null, r.inactive ? h('span.memo', '비활성') : null),
            md.days.map((d) => {
              const m = r.byDate.get(d);
              return h('td.mark', { title: m ? `${timeStr(m.checkedAt)} ${m.by === 'admin' ? '관리자 추가' : ''}` : '' },
                m ? h('span', { class: m.by === 'admin' ? 'by-admin' : '' }, '○') : '');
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

  async function doExcel() {
    try { await downloadMonthXlsx(ym, model(), meals, state.settings); } catch (e) { toast('엑셀 파일을 만들지 못했습니다. ' + (e.message || ''), 'error'); }
  }
  async function doPrint() {
    let signs = {};
    if (meals.some((m) => m.signed)) {
      try { signs = await store.getSignsInRange(`${ym}-01`, `${ym}-31`); } catch (e) { toast(friendlyError(e), 'error'); }
    }
    printMonthly({ ym, md: model(), settings: state.settings, signs });
  }

  load();
  return { update: draw };
}

// ── 설정 ─────────────────────────────────────────────

function sectionSettings(el, { store, state, user }) {
  const titleIn = h('input', { type: 'text' });
  const priceT = h('input', { type: 'number', min: 0, step: 10, inputmode: 'numeric' });
  const priceL = h('input', { type: 'number', min: 0, step: 10, inputmode: 'numeric', placeholder: '비우면 교사와 같음' });
  const signIn = h('input', { type: 'checkbox' });
  let dirty = false;
  const markDirty = () => { dirty = true; saveBtn.disabled = false; };
  [titleIn, priceT, priceL].forEach((i) => i.addEventListener('input', markDirty));
  signIn.addEventListener('change', markDirty);
  const saveBtn = h('button.btn.primary', {
    disabled: true,
    onclick: async () => {
      try {
        await store.saveSettings({
          title: titleIn.value.trim() || '교직원 급식',
          priceTeacher: Number(priceT.value) || 0,
          priceLecturer: priceL.value === '' ? null : Number(priceL.value) || 0,
          signRequired: signIn.checked,
        });
        dirty = false;
        saveBtn.disabled = true;
        toast('설정을 저장했습니다.', 'ok');
      } catch (e) { toast(friendlyError(e), 'error'); }
    },
  }, '설정 저장');

  const dayIn = h('input', { type: 'date', 'aria-label': '급식 없는 날' });
  const fromIn = h('input', { type: 'date', 'aria-label': '시작일' });
  const toIn = h('input', { type: 'date', 'aria-label': '끝나는 날' });
  const daysBox = h('div.chips');
  const usersBox = h('div');

  const idIn = h('input', { type: 'text', placeholder: '예: tablet1 또는 이메일', autocapitalize: 'off', spellcheck: false, required: true, 'aria-label': '아이디' });
  const pwIn = h('input', { type: 'password', placeholder: '비밀번호 6자 이상', autocomplete: 'new-password', minlength: 6, 'aria-label': '비밀번호' });
  let role = 'kiosk';
  const roleIn = h('select', { onchange: (e) => { role = e.target.value; }, 'aria-label': '역할' },
    h('option', { value: 'kiosk' }, '체크 태블릿'), h('option', { value: 'admin' }, '관리자'));

  el.append(
    sectionHead('설정'),
    h('section.panel.form-grid',
      h('h3', '체크 화면과 단가'),
      h('label.field', h('span.field-label', '체크 화면 제목'), titleIn),
      h('div.field-row',
        h('label.field', h('span.field-label', '교사 1회 단가(원)'), priceT),
        h('label.field', h('span.field-label', '강사 1회 단가(원)'), priceL)),
      h('label.check', signIn, h('span', '이름을 누른 뒤 화면에 서명 받기'),
        h('span.field-hint', '급식비 정산에 자필 서명이 필요할 때만 켜세요. 행정실에서 전자 서명을 인정하는지 먼저 확인하세요. 서명은 서명부 인쇄에 들어갑니다.')),
      h('div', saveBtn)),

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
      h('h3', '계정'),
      h('p.muted.small', '체크 태블릿 계정은 이름 목록을 보고 체크만 할 수 있습니다. 관리자 계정은 이 관리 화면을 씁니다. 아이디에 @가 없으면 태블릿용 아이디로 만들어지고, 로그인할 때도 아이디만 적으면 됩니다.'),
      h('form.add-row', {
        onsubmit: async (e) => {
          e.preventDefault();
          const id = idIn.value.trim();
          if (!id) return;
          if (pwIn.value && pwIn.value.length < 6) { toast('비밀번호는 6자 이상이어야 합니다.', 'error'); return; }
          if (!pwIn.value && !id.includes('@')) { toast('태블릿 아이디는 비밀번호가 필요합니다.', 'error'); return; }
          try {
            const r = await store.addUser(id, pwIn.value, role);
            toast(r.existed ? `${displayId(r.email)}는 이미 있는 로그인이라 권한만 주었습니다. 원래 비밀번호로 로그인합니다.` : `${displayId(r.email)} 계정을 만들었습니다.`, 'ok', 5000);
            idIn.value = ''; pwIn.value = '';
            loadUsers();
          } catch (ex) { toast(friendlyError(ex), 'error', 5000); }
        },
      }, idIn, pwIn, roleIn, h('button.btn.primary', { type: 'submit' }, '계정 만들기')),
      h('p.muted.small', '이미 다른 곳에서 쓰는 이메일 계정에 관리자 권한만 주려면 비밀번호 칸을 비워 두세요.'),
      usersBox),

    h('section.panel',
      h('h3', '태블릿 준비'),
      h('ol.steps',
        h('li', '급식실 태블릿의 브라우저(크롬, 사파리)에서 이 앱 주소를 엽니다.'),
        h('li', '위에서 만든 체크 태블릿 아이디로 로그인합니다. 한 번 로그인하면 계속 유지됩니다.'),
        h('li', '브라우저 메뉴의 "홈 화면에 추가"를 누르면 앱처럼 전체 화면으로 열립니다.'),
        h('li', '체크 화면 오른쪽 위 메뉴에서 전체 화면을 켤 수 있습니다. 화면이 꺼지지 않게 태블릿 자동 잠금 시간도 늘려 두세요.'))));

  async function addDays(list) {
    const cur = new Set(state.settings.noMealDays || []);
    list.forEach((d) => cur.add(d));
    try { await store.saveSettings({ noMealDays: [...cur].sort() }); toast(`${list.length}일을 넣었습니다.`, 'ok'); } catch (e) { toast(friendlyError(e), 'error'); }
  }
  async function removeDay(d) {
    const cur = (state.settings.noMealDays || []).filter((x) => x !== d);
    try { await store.saveSettings({ noMealDays: cur }); } catch (e) { toast(friendlyError(e), 'error'); }
  }

  async function loadUsers() {
    let users = [];
    try { users = await store.listUsers(); } catch (e) { put(usersBox, h('p.form-error', friendlyError(e))); return; }
    users.sort((a, b) => (a.role === b.role ? a.email.localeCompare(b.email) : a.role === 'admin' ? -1 : 1));
    put(usersBox, h('table.tbl',
      h('thead', h('tr', h('th', '아이디'), h('th', '역할'), h('th', ''))),
      h('tbody', users.map((u) => h('tr',
        h('td', displayId(u.email), u.email === user.email ? h('span.memo', '나') : null),
        h('td', u.role === 'admin' ? '관리자' : '체크 태블릿'),
        h('td.num', u.email === user.email ? null : h('button.btn.small.ghost', {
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
      priceT.value = s.priceTeacher ? String(s.priceTeacher) : '';
      priceL.value = s.priceLecturer != null && s.priceLecturer !== '' ? String(s.priceLecturer) : '';
      signIn.checked = !!s.signRequired;
    }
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
