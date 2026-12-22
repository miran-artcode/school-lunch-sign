// 급식실 입구 태블릿 화면: 이름을 누르면 오늘 식사가 기록된다
import {
  h, todayStr, timeStr, dateLabel, TYPES, TYPE_KEYS, CANCEL_MINUTES, CHO_FILTERS, initialOf, byName,
  toast, confirmBox, openModal, friendlyError,
} from './util.js';
import { openSignPad } from './signpad.js';

const CHO_THRESHOLD = 24; // 한 탭 인원이 이보다 많으면 초성 버튼을 보인다
const RESULT_MS = 2200;

/** 도장 안 이름: 글자 수에 맞춰 크기를 정한다 */
function sealName(name) {
  const chars = [...name.replace(/\s+/g, '')];
  const n = chars.length;
  if (n > 4) return h('span.seal-name.row', name);
  const size = n <= 2 ? 50 : n === 3 ? 38 : 30;
  return h('span.seal-name', { style: { fontSize: size + 'px' } }, chars.map((c) => h('span', c)));
}

export function renderKiosk(root, { store, user, go }) {
  let staff = [];
  let settings = {};
  let meals = new Map(); // staffId → meal
  let pending = false;
  let date = todayStr();
  const savedTab = localStorage.getItem('kiosk-tab');
  let tab = TYPE_KEYS.includes(savedTab) ? savedTab : 'teacher';
  let cho = null;
  let busy = false;
  let skipNoMeal = false;
  let unsubMeals = () => {};
  let wakeLock = null;

  // ── 뼈대 ──
  const titleEl = h('h1.k-title');
  const dateEl = h('p.k-date');
  const clockEl = h('p.k-clock', { 'aria-label': '현재 시각' });
  const netEl = h('p.k-net', { hidden: true });
  const tabBtns = {};
  const tabsEl = h('nav.k-tabs', { role: 'tablist', 'aria-label': '구분' },
    TYPE_KEYS.map((t) => {
      tabBtns[t] = h('button.k-tab', {
        role: 'tab', dataset: { type: t },
        onclick: () => { tab = t; cho = null; localStorage.setItem('kiosk-tab', t); draw(); },
      });
      return tabBtns[t];
    }));
  const choEl = h('div.k-cho', { role: 'toolbar', 'aria-label': '이름 첫 글자' });
  const gridEl = h('div.k-grid');
  const blockEl = h('div.k-block', { hidden: true });
  const view = h('div.kiosk',
    h('header.k-head',
      h('div.k-head-main', titleEl, dateEl),
      h('div.k-head-side', clockEl,
        h('button.k-menu', { 'aria-label': '메뉴', onclick: openMenu }, h('span', '메뉴')))),
    netEl,
    tabsEl,
    choEl,
    h('main.k-body', gridEl, blockEl),
    h('footer.k-foot', `이름을 누르면 오늘 식사가 기록됩니다. 잘못 눌렀으면 ${CANCEL_MINUTES}분 안에 이름을 다시 눌러 취소하세요.`));
  root.append(view);

  // ── 데이터 구독 ──
  const unsubStaff = store.watchStaff((list) => { staff = list.filter((s) => s.active !== false).sort(byName); draw(); });
  const unsubSettings = store.watchSettings((s) => { settings = s || {}; draw(); });
  function watchMeals() {
    unsubMeals();
    unsubMeals = store.watchMealsByDate(date, (list, hasPending) => {
      meals = new Map(list.map((m) => [m.staffId, m]));
      pending = hasPending;
      draw();
    });
  }
  watchMeals();

  // ── 시계, 날짜 바뀜 ──
  function tick() {
    const now = new Date();
    clockEl.textContent = timeStr(now);
    const t = todayStr(now);
    if (t !== date) { date = t; skipNoMeal = false; watchMeals(); }
  }
  tick();
  const timer = setInterval(tick, 5000);

  // ── 연결 상태 ──
  const onNet = () => draw();
  window.addEventListener('online', onNet);
  window.addEventListener('offline', onNet);

  // ── 화면 켜두기 ──
  async function keepAwake() {
    try { if ('wakeLock' in navigator && document.visibilityState === 'visible') wakeLock = await navigator.wakeLock.request('screen'); } catch { /* 지원 안 함 */ }
  }
  const onVis = () => { if (document.visibilityState === 'visible') keepAwake(); };
  document.addEventListener('visibilitychange', onVis);
  keepAwake();

  // ── 그리기 ──
  function draw() {
    const title = settings.title || '교직원 급식';
    titleEl.textContent = title;
    document.title = title;
    dateEl.textContent = dateLabel(date);

    const offline = !navigator.onLine;
    netEl.hidden = !(offline || pending);
    netEl.textContent = offline
      ? '인터넷 연결이 끊겼습니다. 체크는 이 태블릿에 보관했다가 연결되면 올립니다.'
      : '기록을 올리는 중입니다.';

    // 명단에 없는 구분의 탭은 숨긴다(직원을 따로 체크하지 않는 학교 등)
    const used = TYPE_KEYS.filter((t) => staff.some((s) => s.type === t));
    const shownTabs = used.length ? used : ['teacher'];
    const cur = shownTabs.includes(tab) ? tab : shownTabs[0];
    view.dataset.tab = cur;
    tabsEl.style.setProperty('--tabs', String(shownTabs.length));
    for (const t of TYPE_KEYS) {
      const all = staff.filter((s) => s.type === t);
      const ate = all.filter((s) => meals.has(s.id)).length;
      const b = tabBtns[t];
      b.hidden = !shownTabs.includes(t);
      b.setAttribute('aria-selected', String(t === cur));
      b.replaceChildren(h('span.k-tab-name', TYPES[t]), h('span.k-tab-count', `${ate} / ${all.length}`));
    }

    // 급식 없는 날
    const noMeal = (settings.noMealDays || []).includes(date) && !skipNoMeal;
    blockEl.hidden = !noMeal;
    gridEl.hidden = noMeal;
    choEl.hidden = noMeal;
    if (noMeal) {
      blockEl.replaceChildren(
        h('p.k-block-title', '오늘은 급식이 없는 날로 정해져 있습니다.'),
        h('p', '날짜 설정이 잘못되었다면 관리자에게 알려 주세요.'),
        h('button.btn', { onclick: () => { skipNoMeal = true; draw(); } }, '그래도 체크 화면 열기'));
      return;
    }

    const list = staff.filter((s) => s.type === cur);

    // 초성
    if (list.length > CHO_THRESHOLD) {
      const have = new Set(list.map((s) => initialOf(s.name)));
      const opts = [null, ...CHO_FILTERS.filter((c) => have.has(c)), ...(have.has('기타') ? ['기타'] : [])];
      choEl.hidden = false;
      choEl.replaceChildren(...opts.map((c) => h('button.k-cho-btn', {
        'aria-pressed': String(cho === c),
        onclick: () => { cho = c; draw(); },
      }, c || '전체')));
    } else {
      choEl.hidden = true;
      cho = null;
    }

    const shown = cho ? list.filter((s) => initialOf(s.name) === cho) : list;
    if (!shown.length) {
      gridEl.replaceChildren(h('p.k-empty', list.length
        ? '이 글자로 시작하는 이름이 없습니다.'
        : `${TYPES[cur]} 명단이 비어 있습니다. 관리 화면의 명단에서 등록하세요.`));
      return;
    }
    gridEl.replaceChildren(...shown.map(nameCell));
  }

  function nameCell(s) {
    const m = meals.get(s.id);
    return h('button.k-name', {
      class: m ? 'done' : '',
      'aria-label': m ? `${s.name} ${s.memo || ''}, ${timeStr(m.checkedAt)} 기록됨` : `${s.name} ${s.memo || ''}`,
      onclick: () => onPick(s),
    },
    h('span.k-name-text', s.name),
    s.memo ? h('span.k-name-memo', s.memo) : null,
    m ? h('span.k-name-time', timeStr(m.checkedAt)) : null,
    m ? h('span.k-stamp', { 'aria-hidden': 'true' }, '확인') : null);
  }

  // ── 누르기 ──
  async function onPick(s) {
    if (busy) return;
    const m = meals.get(s.id);
    if (m) return showAlready(s, m);
    busy = true;
    try {
      let sign = null;
      if (settings.signRequired) {
        sign = await openSignPad(`${s.name} 선생님, 서명해 주세요`);
        if (!sign) return;
      }
      const { done } = store.checkIn({ date, staff: s, by: 'kiosk', sign });
      // 연결이 느려도 줄이 밀리지 않도록 바로 결과를 보여 주고, 실패하면 알린다
      done.catch((e) => toast(`${s.name}: ${friendlyError(e)}`, 'error', 5000));
      showResult(s);
    } finally {
      busy = false;
    }
  }

  function showResult(s) {
    let t;
    let closed = false;
    const close = openModal(
      h('div.k-result', { onclick: (e) => { if (!e.target.closest('button')) close(); } },
        h('div.seal', { 'aria-hidden': 'true' }, sealName(s.name)),
        h('p.k-result-name', `${s.name} 선생님`),
        h('p.k-result-msg', `${timeStr(new Date())} 기록했습니다`),
        h('button.btn.ghost.k-undo', {
          onclick: async () => {
            close();
            const m = meals.get(s.id);
            if (!m) return;
            try { await store.cancelMeal(m); toast(`${s.name} 기록을 취소했습니다.`); } catch (e) { toast(friendlyError(e), 'error'); }
          },
        }, '잘못 눌렀어요')),
      {
        onClose: () => {
          if (closed) return;
          closed = true;
          clearTimeout(t);
          cho = null; // 다음 사람을 위해 처음 상태로
          gridEl.scrollTop = 0;
          window.scrollTo(0, 0);
          draw();
        },
      });
    t = setTimeout(close, RESULT_MS);
  }

  function showAlready(s, m) {
    const canCancel = Date.now() - m.checkedAt.getTime() < CANCEL_MINUTES * 60 * 1000;
    let t;
    const close = openModal(
      h('div.k-result.already',
        h('div.seal.dim', { 'aria-hidden': 'true' }, sealName(s.name)),
        h('p.k-result-name', `${s.name} 선생님`),
        h('p.k-result-msg', `${timeStr(m.checkedAt)}에 이미 기록했습니다`),
        canCancel
          ? h('button.btn.danger', {
            onclick: async () => {
              close();
              try { await store.cancelMeal(m); toast(`${s.name} 기록을 취소했습니다.`); } catch (e) { toast(friendlyError(e), 'error'); }
            },
          }, '기록 취소')
          : h('p.k-result-note', '취소하려면 관리자에게 알려 주세요.'),
        h('button.btn.ghost', { onclick: () => close() }, '닫기')),
      { onClose: () => clearTimeout(t) });
    t = setTimeout(close, 4000);
  }

  // ── 메뉴 ──
  function openMenu() {
    const fs = !!document.fullscreenElement;
    const close = openModal(h('div.k-menu-panel',
      h('h2', '메뉴'),
      h('p.muted', `로그인: ${user.email.split('@')[0]}`),
      document.fullscreenEnabled ? h('button.btn.block', {
        onclick: async () => {
          close();
          try { fs ? await document.exitFullscreen() : await document.documentElement.requestFullscreen(); } catch { /* 무시 */ }
        },
      }, fs ? '전체 화면 끄기' : '전체 화면으로 보기') : null,
      user.role === 'admin' ? h('button.btn.block', { onclick: () => { close(); go(''); } }, '관리 화면으로') : null,
      h('button.btn.block.danger', {
        onclick: async () => {
          close();
          const ok = await confirmBox({
            title: '로그아웃할까요?',
            body: '로그아웃하면 이 태블릿에서 다시 로그인해야 체크할 수 있습니다.',
            ok: '로그아웃', danger: true,
          });
          if (ok) store.signOut();
        },
      }, '로그아웃'),
      h('button.btn.ghost.block', { onclick: () => close() }, '닫기')));
  }

  return () => {
    unsubStaff(); unsubSettings(); unsubMeals();
    clearInterval(timer);
    window.removeEventListener('online', onNet);
    window.removeEventListener('offline', onNet);
    document.removeEventListener('visibilitychange', onVis);
    if (wakeLock) wakeLock.release().catch(() => {});
    document.title = '교직원 급식 확인';
  };
}
