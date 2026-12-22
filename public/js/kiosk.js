// 급식실 입구 태블릿 화면: 이름을 누르면 오늘 식사가 기록된다
import {
  h, todayStr, timeStr, dateLabel, TYPES, TYPE_KEYS, TYPE_INFO, CHO_FILTERS, initialOf, byName,
  isWalkInId, newWalkInId, honorOf,
  toast, confirmBox, openModal, friendlyError,
} from './util.js';
import { openSignPad } from './signpad.js';

const CHO_THRESHOLD = 24; // 한 탭 인원이 이보다 많으면 초성 버튼을 보인다
const PENDING_NOTICE_MS = 4000;
const STAMP_MS = 1400; // 방금 기록한 칸에 도장이 찍히는 효과 길이
const RETAP_MS = 900; // 같은 이름을 이 안에 또 누르면 두 번 눌린 것으로 보고 무시한다
const AGAIN_MS = 12000; // 다시 눌러 뜬 창은 손대지 않으면 이만큼 뒤에 닫는다
const IDLE_RESET_MS = 5000; // 기록하고 이만큼 손대지 않으면 초성 거르기를 풀고 맨 위로 돌아간다

/** 이름 칸 아래 기록 줄의 말: out은 취소, in·live는 확인 */
const logWord = (k) => (k === 'out' ? '취소' : '확인');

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
  let cancels = new Map(); // staffId → 그날 취소한 기록들(취소한 순서)
  let pending = false;
  let date = todayStr();
  const savedTab = localStorage.getItem('kiosk-tab');
  let tab = TYPE_KEYS.includes(savedTab) ? savedTab : 'teacher';
  let cho = null;
  let busy = false;
  let skipNoMeal = false;
  let unsubMeals = () => {};
  let unsubCancels = () => {};
  let wakeLock = null;
  let pendingSince = 0;
  // 체험 저장소는 구독하자마자 draw를 부르므로, draw가 쓰는 값은 구독보다 먼저 선언한다
  const stampedAt = new Map(); // staffId → 이 태블릿에서 방금 기록한 시각(도장 효과)
  let lastTap = { id: null, at: 0 };
  let resetTimer = 0;

  // ── 뼈대 ──
  const titleText = h('span');
  const titleEl = h('h1.k-title', h('span.k-rice', { 'aria-hidden': 'true' }, '🍚'), titleText);
  const dateEl = h('p.k-date');
  const clockEl = h('p.k-clock', { 'aria-label': '현재 시각' });
  const netEl = h('p.k-net', { hidden: true });
  const tabsEl = h('nav.k-tabs', { role: 'tablist', 'aria-label': '구분' });
  const choEl = h('div.k-cho', { role: 'toolbar', 'aria-label': '이름 첫 글자' });
  const gridEl = h('div.k-grid');
  const blockEl = h('div.k-block', { hidden: true });
  const view = h('div.kiosk',
    h('header.k-head',
      h('div.k-head-main', titleEl),
      h('div.k-head-side',
        h('div.k-now', dateEl, clockEl),
        h('button.k-menu', { 'aria-label': '메뉴', onclick: openMenu }, h('span', '메뉴')))),
    netEl,
    tabsEl,
    choEl,
    h('main.k-body', gridEl, blockEl),
    h('footer.k-foot', '이름을 누르면 바로 기록됩니다. 잘못 눌렀으면 그날 안에 이름을 한 번 더 눌러 취소하세요. 확인·취소한 시각은 이름 아래에 남습니다.'));
  root.append(view);
  // 기록한 뒤 누가 화면을 만지면 처음 상태로 돌아가는 시간을 미룬다
  view.addEventListener('pointerdown', () => { if (resetTimer) scheduleReset(); });

  // ── 데이터 구독 ──
  const unsubStaff = store.watchStaff((list) => { staff = list.filter((s) => s.active !== false).sort(byName); draw(); });
  const unsubSettings = store.watchSettings((s) => { settings = s || {}; draw(); });
  function watchMeals() {
    unsubMeals();
    unsubCancels();
    cancels = new Map();
    unsubCancels = store.watchCancelsByDate(date, (list) => {
      cancels = new Map();
      for (const c of list.sort((a, b) => a.cancelledAt - b.cancelledAt)) {
        if (!cancels.has(c.staffId)) cancels.set(c.staffId, []);
        cancels.get(c.staffId).push(c);
      }
      draw();
    });
    unsubMeals = store.watchMealsByDate(date, (list, hasPending) => {
      meals = new Map(list.map((m) => [m.staffId, m]));
      pending = hasPending;
      // 올리는 데 잠깐 걸리는 건 알리지 않고, 몇 초 넘게 밀릴 때만 띠를 보인다
      if (!pending) pendingSince = 0;
      else if (!pendingSince) { pendingSince = Date.now(); setTimeout(draw, PENDING_NOTICE_MS + 100); }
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
    for (const [id, at] of stampedAt) if (now - at > STAMP_MS) stampedAt.delete(id);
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
    titleText.textContent = title;
    document.title = title;
    dateEl.textContent = dateLabel(date);

    const offline = !navigator.onLine;
    const waiting = [...meals.values()].filter((m) => m.pending).length;
    const slow = pending && pendingSince && Date.now() - pendingSince >= PENDING_NOTICE_MS;
    netEl.hidden = !(offline || slow);
    netEl.textContent = offline
      ? `인터넷이 끊겼습니다. 체크는 그대로 하시면 됩니다. 기록은 이 태블릿에 보관했다가 연결되면 저절로 올라갑니다.${waiting ? ` (보관 중 ${waiting}건)` : ''}`
      : waiting
        ? `인터넷이 느려 기록 ${waiting}건이 아직 올라가지 않았습니다. 이 태블릿에 보관되어 있고 연결되면 저절로 올라갑니다.`
        : '기록을 올리는 중입니다.';

    // 명단이 빈 구분의 탭은 숨긴다. 이름을 적어 기록하는 구분(외부인 등)은 늘 보인다.
    const used = TYPE_KEYS.filter((t) => TYPE_INFO[t].walkIn || staff.some((s) => s.type === t));
    const shownTabs = used.length ? used : TYPE_KEYS.slice(0, 1);
    const cur = shownTabs.includes(tab) ? tab : shownTabs[0];
    const walkIn = !!(TYPE_INFO[cur] && TYPE_INFO[cur].walkIn);
    view.dataset.tab = cur;
    tabsEl.replaceChildren(...shownTabs.map((t) => {
      const all = staff.filter((s) => s.type === t);
      const ate = [...meals.values()].filter((m) => m.type === t).length;
      return h('button.k-tab', {
        role: 'tab', dataset: { type: t }, 'aria-selected': String(t === cur),
        onclick: () => { tab = t; cho = null; localStorage.setItem('kiosk-tab', t); draw(); },
      }, h('span.k-tab-name', TYPES[t]), h('span.k-tab-count', TYPE_INFO[t].walkIn ? `${ate}명` : `${ate} / ${all.length}`));
    }));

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
    // 이름을 적어 기록한 오늘 기록(취소한 사람도 확인·취소 시각과 함께 남긴다)
    const walkSeen = new Set();
    const walkMeals = [...meals.values(), ...[...cancels.values()].flat()]
      .filter((x) => x.type === cur && isWalkInId(x.staffId))
      .sort((a, b) => a.checkedAt - b.checkedAt)
      .filter((x) => !walkSeen.has(x.staffId) && walkSeen.add(x.staffId))
      .map((x) => ({ id: x.staffId, name: x.name, memo: x.memo, type: x.type }));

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
    if (walkIn) {
      gridEl.replaceChildren(
        h('button.k-name.k-walkin', { onclick: () => openWalkIn(cur) },
          h('span.k-name-text', '이름 적고 기록'),
          h('span.k-name-memo', `명단에 없는 ${TYPES[cur]}`)),
        ...shown.map(nameCell), ...walkMeals.map(nameCell));
      return;
    }
    if (!shown.length) {
      gridEl.replaceChildren(h('p.k-empty', list.length
        ? '이 글자로 시작하는 이름이 없습니다.'
        : `${TYPES[cur]} 명단이 비어 있습니다. 관리 화면의 명단에서 등록하세요.`));
      return;
    }
    gridEl.replaceChildren(...shown.map(nameCell));
  }

  /**
   * 취소한 적이 있으면 확인·취소 시각을 차례로 돌려준다. 없으면 null.
   * in: 취소된 확인, out: 취소, live: 지금 살아 있는 확인
   */
  function historyOf(id, m) {
    const list = cancels.get(id);
    if (!list || !list.length) return null;
    const rows = list.flatMap((c) => [['in', c.checkedAt], ['out', c.cancelledAt]]);
    if (m) rows.push(['live', m.checkedAt]);
    return rows;
  }

  function nameCell(s) {
    const m = meals.get(s.id);
    const log = historyOf(s.id, m);
    const said = log ? log.map(([k, t]) => `${timeStr(t)} ${logWord(k)}`).join(', ')
      : m ? `${timeStr(m.checkedAt)} 기록됨` : '';
    // 방금 기록한 칸은 도장이 찍히는 효과를 보인다. 칸을 새로 그려도 효과가 처음부터 다시 돌지 않게 지난 시간만큼 앞당긴다.
    const age = m && stampedAt.has(s.id) ? Date.now() - stampedAt.get(s.id) : Infinity;
    const fresh = age < STAMP_MS;
    const ahead = fresh ? { animationDelay: `-${age}ms` } : null;
    return h('button.k-name', {
      class: [m ? 'done' : '', fresh ? 'fresh' : ''].filter(Boolean).join(' '),
      style: ahead,
      dataset: { id: s.id },
      'aria-label': [s.name, s.memo, said].filter(Boolean).join(' '),
      onclick: () => onPick(s),
    },
    h('span.k-name-text', s.name),
    s.memo ? h('span.k-name-memo', s.memo) : null,
    log
      ? h('span.k-log', log.map(([k, t]) => h('span.k-log-row', { class: k },
        k === 'live' ? h('span.k-rice', { 'aria-hidden': 'true' }, '🍚') : null,
        h('span.k-log-time', timeStr(t)), logWord(k))))
      : m ? h('span.k-name-time', h('span.k-rice', { 'aria-hidden': 'true' }, '🍚'), timeStr(m.checkedAt)) : null,
    m ? h('span.k-stamp', { 'aria-hidden': 'true', style: ahead }, '확인') : null);
  }

  // ── 이름 적고 기록(외부인 등) ──
  function openWalkIn(type) {
    if (busy) return;
    const nameIn = h('input', { type: 'text', maxlength: 20, required: true, autocomplete: 'off', 'aria-label': '이름' });
    const memoIn = h('input', { type: 'text', maxlength: 30, autocomplete: 'off', placeholder: '예: 학부모, 실습생, 업체', 'aria-label': '소속이나 용무' });
    const close = openModal(h('form.k-walkin-form', {
      onsubmit: (e) => {
        e.preventDefault();
        const name = nameIn.value.trim();
        if (!name) return;
        close();
        onPick({ id: newWalkInId(), name, memo: memoIn.value.trim(), type, walkIn: true });
      },
    },
    h('h2', `${TYPES[type]} 기록`),
    h('label.field', h('span.field-label', '이름'), nameIn),
    h('label.field', h('span.field-label', '소속이나 용무 (적지 않아도 됩니다)'), memoIn),
    h('div.modal-actions',
      h('button.btn.ghost', { type: 'button', onclick: () => close() }, '닫기'),
      h('button.btn.primary', { type: 'submit' }, '기록'))));
    setTimeout(() => nameIn.focus(), 50);
  }

  // ── 누르기 ──
  // 처음 누르면 창 없이 바로 기록하고 그 칸에 도장을 찍는다. 이미 기록한 이름을 다시 누르면 취소·닫기 창을 연다.
  async function onPick(s) {
    if (busy) return;
    // 손가락이 두 번 닿은 것은 다시 누른 것으로 치지 않는다
    const now = Date.now();
    if (lastTap.id === s.id && now - lastTap.at < RETAP_MS) return;
    lastTap = { id: s.id, at: now };
    const m = meals.get(s.id);
    if (m) return showAgain(s, m);
    busy = true;
    try {
      let sign = null;
      if (settings.signRequired) {
        sign = await openSignPad(`${s.name} ${honorOf(s.type)}, 서명해 주세요`);
        if (!sign) return;
      }
      stampedAt.set(s.id, Date.now());
      lastTap = { id: s.id, at: Date.now() };
      const { done } = store.checkIn({ date, staff: s, by: 'kiosk', sign });
      // 연결이 느려도 줄이 밀리지 않도록 기다리지 않고, 실패하면 알린다
      done.catch((e) => toast(`${s.name}: ${friendlyError(e)}`, 'error', 5000));
      reveal(s.id);
      scheduleReset();
    } finally {
      busy = false;
    }
  }

  /** 방금 기록한 칸이 화면 밖이면 보이게 한다(이름 적고 기록한 칸은 맨 끝에 생긴다) */
  function reveal(id) {
    setTimeout(() => {
      const el = [...gridEl.children].find((c) => c.dataset && c.dataset.id === id);
      if (el) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }, 150);
  }

  /** 기록하고 한동안 아무도 만지지 않으면 다음 사람을 위해 처음 상태(초성 전체, 맨 위)로 돌린다 */
  function scheduleReset() {
    clearTimeout(resetTimer);
    resetTimer = setTimeout(() => {
      resetTimer = 0;
      if (document.querySelector('#modal-root .modal-wrap')) return; // 창을 보고 있으면 그대로 둔다
      if (cho !== null) { cho = null; draw(); }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }, IDLE_RESET_MS);
  }

  /** 이미 기록한 이름을 다시 눌렀을 때: 기록 취소 또는 닫기 */
  function showAgain(s, m) {
    // 태블릿은 그날 기록을 그날 안에 취소할 수 있다(보안 규칙도 서울 자정까지 받는다)
    const canCancel = (m.date || date) === todayStr();
    const log = historyOf(s.id, m);
    let t;
    const close = openModal(
      h('div.k-again',
        h('div.seal', { 'aria-hidden': 'true' }, sealName(s.name)),
        h('p.k-again-name', `${s.name} ${honorOf(s.type)}`),
        h('p.k-again-msg', `${timeStr(m.checkedAt)}에 기록했습니다`),
        log ? h('ol.k-again-log', { 'aria-label': '오늘 확인하고 취소한 시각' },
          log.map(([k, tm]) => h('li', { class: k }, h('span.k-log-time', timeStr(tm)), logWord(k)))) : null,
        canCancel ? null : h('p.k-again-note', '날짜가 지나 여기서는 취소할 수 없습니다. 관리자에게 알려 주세요.'),
        h('div.k-again-actions',
          h('button.btn.k-close', { onclick: () => close() }, '닫기'),
          canCancel ? h('button.btn.k-cancel', { onclick: () => { close(); cancel(s, m); } }, '기록 취소') : null)),
      { onClose: () => clearTimeout(t) });
    t = setTimeout(close, AGAIN_MS);
  }

  /** 기록 취소. 인터넷이 끊겨도 화면에서는 바로 지워지고 연결되면 올라가므로 기다리지 않는다 */
  function cancel(s, m) {
    // 끊긴 채 취소하고 자정이 지난 뒤 연결되면 서버가 거절한다. 그때는 기록이 되살아나므로 알린다.
    Promise.resolve().then(() => store.cancelMeal(m))
      .catch((e) => toast(/permission/.test(String(e && e.code))
        ? `${s.name} 기록 취소가 늦게 전달되어 서버가 받지 않았습니다. 관리자에게 취소를 부탁하세요.`
        : `${s.name}: ${friendlyError(e)}`, 'error', 8000));
    toast(`${s.name} 기록을 취소했습니다.`);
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
      user.role === 'admin' ? h('button.btn.block', { onclick: () => { close(); go('', '/'); } }, '관리 화면으로') : null,
      h('button.btn.block.danger', {
        onclick: async () => {
          close();
          const unsent = pending || !navigator.onLine;
          const ok = await confirmBox({
            title: '로그아웃할까요?',
            body: unsent
              ? '아직 올라가지 않은 기록이 있을 수 있습니다. 로그아웃하면 같은 아이디로 다시 로그인할 때까지 올라가지 않습니다. 인터넷이 연결되고 위의 노란 띠가 사라진 뒤 로그아웃하세요.'
              : '로그아웃하면 이 태블릿에서 다시 로그인해야 체크할 수 있습니다.',
            ok: '로그아웃', danger: true,
          });
          if (ok) store.signOut();
        },
      }, '로그아웃'),
      h('button.btn.ghost.block', { onclick: () => close() }, '닫기')));
  }

  return () => {
    unsubStaff(); unsubSettings(); unsubMeals(); unsubCancels();
    clearInterval(timer);
    clearTimeout(resetTimer);
    window.removeEventListener('online', onNet);
    window.removeEventListener('offline', onNet);
    document.removeEventListener('visibilitychange', onVis);
    if (wakeLock) wakeLock.release().catch(() => {});
    document.title = '교직원 급식 확인';
  };
}
