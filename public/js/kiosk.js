// 급식실 입구 태블릿 화면: 이름을 누르면 오늘 식사가 기록된다
import {
  h, todayStr, timeStr, dateLabel, TYPES, TYPE_KEYS, TYPE_INFO, CANCEL_MINUTES, CHO_FILTERS, initialOf, byName,
  isWalkInId, newWalkInId, honorOf,
  toast, openModal, friendlyError, put,
} from './util.js';
import { openSignPad } from './signpad.js';
import { createFun, funConfig, growScale } from './fun.js';
import { riceSvg } from './rice.js';

const CHO_THRESHOLD = 24; // 한 탭 인원이 이보다 많으면 초성 버튼을 보인다
const EAT_WORDS = ['냠냠!', '한 숟갈 더!', '꿀꺽! 고마워요', '아이 맛있어!', '쑥쑥 크는 중!'];
const MASCOT_ROOM = 130; // 명단 아래 빈칸이 이보다 낮으면 밥알이를 칠판에 세운다
const PENDING_NOTICE_MS = 4000;
const STAMP_MS = 1400; // 방금 기록한 칸에 도장이 찍히는 효과 길이
const RETAP_MS = 900; // 같은 이름을 이 안에 또 누르면 두 번 눌린 것으로 보고 무시한다
const AGAIN_MS = 12000; // 다시 눌러 뜬 창은 손대지 않으면 이만큼 뒤에 닫는다
const IDLE_RESET_MS = 5000; // 기록하고 이만큼 손대지 않으면 초성 거르기를 풀고 맨 위로 돌아간다

/** 이름 칸 아래 기록 줄의 말: out은 취소, in·live는 확인 */
const logWord = (k) => (k === 'out' ? '취소' : '확인');

/** 빈칸에 서 있는 밥알이. 놀이를 켜 두면 이름을 누를 때마다 한 숟갈 먹고 바로 자라며, 날마다 새로 시작한다. */
function riceMascot() {
  const fig = h('div.rice-fig');
  const bubble = h('p.rice-bubble', '맛있게 드세요!');
  const bar = h('span.rice-bar-fill');
  const cap = h('p.rice-cap');
  const meter = h('div.rice-meter', { hidden: true }, h('div.rice-bar', bar), cap);
  const el = h('div.k-mascot', { 'aria-hidden': 'true' }, fig, h('div.rice-side', bubble, meter));
  let level = -1;
  let timer = 0;
  return {
    el,
    /** g: fun.growth()의 값. null이면 자라지 않는 보통 모습 */
    update(g) {
      const next = g ? g.level : 0;
      if (next !== level) { level = next; fig.innerHTML = riceSvg(level); }
      fig.style.setProperty('--grow', growScale(g));
      meter.hidden = !g;
      el.classList.toggle('growing', !!g);
      if (!g) return;
      bar.style.width = `${Math.round(g.part * 100)}%`;
      cap.textContent = g.level >= g.max
        ? `다 컸어요! 오늘 ${g.count}숟갈`
        : `오늘 ${g.count}숟갈 · 다음 선물까지 ${g.left}숟갈`;
    },
    /** 한 숟갈 먹는 모습 */
    eat(words) {
      clearTimeout(timer);
      fig.classList.remove('eat');
      void fig.offsetWidth; // 연달아 눌러도 먹는 모습이 처음부터 다시 나오게 한다
      fig.classList.add('eat');
      bubble.textContent = words;
      timer = setTimeout(() => { fig.classList.remove('eat'); bubble.textContent = '맛있게 드세요!'; }, 2200);
    },
    stop() { clearTimeout(timer); },
  };
}

/** 도장 안 이름: 글자 수에 맞춰 크기를 정한다 */
function sealName(name) {
  const chars = [...name.replace(/\s+/g, '')];
  const n = chars.length;
  if (n > 4) return h('span.seal-name.row', name);
  const size = n <= 2 ? 50 : n === 3 ? 38 : 30;
  return h('span.seal-name', { style: { fontSize: size + 'px' } }, chars.map((c) => h('span', c)));
}

export function renderKiosk(root, { store }) {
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
  let moreTimer = 0;
  // 재미 요소(fun.js): 기록한 뒤 칠판 자리에 잠깐 뜨는 쪽지·놀이·기록
  const fun = createFun(store, () => draw()); // 투표·기록이 바뀌면 칠판 아래 표시를 새로 그린다
  let funTimer = 0;
  let funTagKey = '';
  let mealsReady = false;

  // ── 뼈대 ──
  const titleText = h('span');
  const titleEl = h('h1.k-title', titleText);
  const dateEl = h('p.k-date');
  const clockEl = h('p.k-clock', { 'aria-label': '현재 시각' });
  const netEl = h('p.k-net', { hidden: true });
  const tabsEl = h('nav.k-tabs', { role: 'tablist', 'aria-label': '구분' });
  const choEl = h('div.k-cho', { role: 'toolbar', 'aria-label': '이름 첫 글자' });
  const gridEl = h('div.k-grid');
  const blockEl = h('div.k-block', { hidden: true });
  const funTagEl = h('p.k-fun-tag', { hidden: true });
  const funHintEl = h('p.k-fun-hint', { hidden: true }, '이름을 누르면 여기에 나옵니다');
  // 칠판의 놀이 자리에 뜨는 카드. 글만 있는 카드는 아무 데나, 버튼이 있는 놀이는 ×를 눌러야 닫힌다(버튼을 빗나가도 닫히지 않게).
  const funEl = h('div.k-fun', {
    hidden: true, role: 'status', 'aria-live': 'polite',
    onclick: (e) => { if (e.target.closest('.fun-close') || !funEl.querySelector('.fun-act button')) hideFun(); },
  });
  const mascot = riceMascot();
  const mascotEl = mascot.el;
  // 명단이 길어 아래에 밥알이가 설 빈칸이 없으면 칠판의 놀이 자리에 대신 세운다(.no-room)
  const miniFig = h('div.k-mini-fig');
  const miniCap = h('span');
  const miniEl = h('div.k-mini', { 'aria-hidden': 'true' }, miniFig, miniCap);
  let miniLevel = -1;
  function drawMini(g) {
    const level = g ? g.level : 0;
    if (level !== miniLevel) { miniLevel = level; miniFig.innerHTML = riceSvg(level); }
    miniFig.style.setProperty('--grow', growScale(g));
    miniCap.textContent = g ? `오늘 ${g.count}숟갈 먹었어요` : '맛있게 드세요!';
  }
  // 명단 아래 남은 빈칸의 높이를 재서 캐릭터 크기를 맞춘다
  const roomObs = new ResizeObserver(([e]) => {
    mascotEl.style.setProperty('--room', Math.round(e.contentRect.height) + 'px');
    view.classList.toggle('no-room', e.contentRect.height < MASCOT_ROOM);
  });
  // 칠판: 제목, 날짜와 시각, 그 아래 놀이 자리(k-stage). 가로로 둔 태블릿에서는 오른쪽에, 세로로 두면 위에 선다(style.css).
  // 놀이 자리는 크기가 정해져 있어 카드가 떠도 탭과 이름 칸이 밀리거나 가려지지 않는다.
  // 그 아래 구분 탭이 명부 종이 위쪽에 붙은 색인표처럼 달리고, 초성 버튼과 이름 칸은 종이 안에 있다.
  // 이름이 아래로 더 있으면 종이 아래쪽에 알린다
  const sheetEl = h('section.k-sheet', choEl, gridEl, blockEl);
  const showMore = () => sheetEl.classList.toggle('more', gridEl.scrollHeight - gridEl.scrollTop - gridEl.clientHeight > 24);
  gridEl.addEventListener('scroll', showMore, { passive: true });
  const gridObs = new ResizeObserver(showMore);
  const faceEl = h('div.k-board-face',
    // 메뉴 버튼은 두지 않는다: 로그아웃 등은 주소 끝에 /admin을 붙인 화면에서 비밀번호를 넣고 한다
    h('div.k-board-top', titleEl, h('div.k-now', dateEl, clockEl)),
    h('div.k-stage', funEl, h('div.k-idle', h('div.k-idle-text', funTagEl, funHintEl), miniEl)));
  const view = h('div.kiosk',
    h('header.k-board', faceEl,
      h('div.k-ledge', { 'aria-hidden': 'true' }, h('span.k-chalk'))),
    netEl,
    h('main.k-body',
      tabsEl,
      sheetEl,
      mascotEl),
    h('footer.k-foot', `이름을 누르면 바로 기록됩니다. 잘못 눌렀으면 ${CANCEL_MINUTES}분 안에 이름을 한 번 더 눌러 취소하세요.`));
  root.append(view);
  roomObs.observe(mascotEl);
  gridObs.observe(gridEl);
  // 기록한 뒤 누가 화면을 만지면 처음 상태로 돌아가는 시간을 미룬다
  view.addEventListener('pointerdown', () => { if (resetTimer) scheduleReset(); });

  // ── 데이터 구독 ──
  const unsubStaff = store.watchStaff((list) => { staff = list.filter((s) => s.active !== false).sort(byName); draw(); syncFun(); });
  const unsubSettings = store.watchSettings((s) => { settings = s || {}; draw(); syncFun(); });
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
      if (!mealsReady) { mealsReady = true; setTimeout(syncFun, 0); }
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
    if (t !== date) {
      // 어제 기록을 재미 요소의 횟수에 더해 둔다(인터넷이 끊겨도 이어서 센다)
      fun.rollDay(date, t, [...meals.values()], staff.map((s) => s.id));
      hideFun();
      date = t; skipNoMeal = false; mealsReady = false; watchMeals();
    }
    for (const [id, at] of stampedAt) if (now - at > STAMP_MS) stampedAt.delete(id);
  }
  tick();
  const timer = setInterval(tick, 5000);

  // ── 연결 상태 ──
  const onNet = () => { draw(); syncFun(); };
  window.addEventListener('online', onNet);
  window.addEventListener('offline', onNet);

  // ── 화면 켜두기 ──
  // 절전 모드 등으로 시스템이 풀어 버려도 다시 요청한다(5초마다, 화면을 누를 때마다).
  let asking = false;
  async function keepAwake() {
    if (asking || (wakeLock && !wakeLock.released)) return;
    if (!('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
    asking = true;
    try {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } catch { /* 지원 안 함, 절전 모드 */ }
    asking = false;
  }
  const onVis = () => { if (document.visibilityState === 'visible') keepAwake(); };
  document.addEventListener('visibilitychange', onVis);
  document.addEventListener('pointerdown', keepAwake);
  const awakeTimer = setInterval(keepAwake, 5000);
  keepAwake();

  // ── 그리기 ──
  function draw() {
    // 칸 수만 바뀌고 종이 크기는 그대로일 때도 있어, 그린 뒤에 따로 잰다
    clearTimeout(moreTimer);
    moreTimer = setTimeout(showMore, 0);
    const title = settings.title || '교직원 급식';
    titleText.textContent = title;
    document.title = title;
    dateEl.textContent = dateLabel(date);
    // 칠판 제목 아래 '오늘은 ○○ 날'(밸런스 게임과 5초 도전 날에는 지금 결과). 바뀔 때만 다시 그린다.
    const tag = fun.tag(date, settings);
    if (tag !== funTagKey) {
      funTagKey = tag;
      funTagEl.textContent = tag || '';
      funTagEl.hidden = !tag;
      funHintEl.hidden = !tag;
      if (!tag) hideFun();
    }
    const grown = growth();
    mascot.update(grown);
    drawMini(grown);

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
    mascotEl.hidden = noMeal;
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
      class: [m ? 'done' : '', fresh ? 'fresh' : '', [...s.name].length > 3 ? 'long' : ''].filter(Boolean).join(' '),
      style: ahead,
      dataset: { id: s.id },
      'aria-label': [s.name, s.memo, said].filter(Boolean).join(' '),
      onclick: () => onPick(s),
    },
    h('span.k-name-text', s.name),
    s.memo ? h('span.k-name-memo', s.memo) : null,
    log
      ? h('span.k-log', log.map(([k, t]) => h('span.k-log-row', { class: k },
        h('span.k-log-time', timeStr(t)), logWord(k))))
      : m ? h('span.k-name-time', timeStr(m.checkedAt)) : null,
    // 서명부의 도장 자리: 비어 있으면 옅은 점선 동그라미, 기록하면 그 자리에 도장이 찍힌다
    h('span.k-slot', { 'aria-hidden': 'true' },
      m ? h('span.k-stamp', { style: ahead }, '확인') : null));
  }

  // ── 이름 적고 기록(외부인 등) ──
  function openWalkIn(type) {
    if (busy) return;
    const nameIn = h('input', { type: 'text', inputmode: 'text', enterkeyhint: 'done', maxlength: 20, required: true, autocomplete: 'off', 'aria-label': '이름' });
    const memoIn = h('input', { type: 'text', inputmode: 'text', enterkeyhint: 'done', maxlength: 30, autocomplete: 'off', placeholder: '예: 학부모, 실습생, 업체', 'aria-label': '소속이나 용무' });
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
    // 태블릿 화면 키보드가 바로 뜨도록 버튼을 누른 그 순간에 이름 칸을 고른다.
    // 잠시 뒤(setTimeout)에 고르면 태블릿 브라우저가 키보드를 띄우지 않는다.
    nameIn.focus();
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
      const order = [...meals.keys()].filter((id) => id !== s.id).length + 1; // 오늘 몇 번째 기록인지
      const { done } = store.checkIn({ date, staff: s, by: 'kiosk', sign });
      // 연결이 느려도 줄이 밀리지 않도록 기다리지 않고, 실패하면 알린다
      done.catch((e) => toast(`${s.name}: ${friendlyError(e)}`, 'error', 5000));
      reveal(s.id);
      scheduleReset();
      showFun(s, order);
      if (growth()) mascot.eat(EAT_WORDS[Math.floor(Math.random() * EAT_WORDS.length)]);
    } finally {
      busy = false;
    }
  }

  // ── 재미 요소 ──
  /** 오늘 밥알이가 얼마나 자랐는지. 놀이를 껐으면 null */
  function growth() {
    return fun.growth({ settings, today: meals.size, staffCount: staff.length });
  }
  /** 기록한 뒤 칠판 자리에 카드를 잠깐 띄운다. 카드에 문제가 생겨도 기록에는 영향이 없다. */
  function showFun(s, order) {
    let c = null;
    try {
      c = fun.card(s, { date, settings, order, staffCount: staff.length, hold: holdFun });
    } catch (e) {
      console.warn('[fun]', e);
    }
    if (!c) { hideFun(); return; }
    funEl.replaceChildren(c.el);
    funEl.hidden = false;
    // 명단을 내려 칠판이 가려져 있으면 카드를 화면 맨 위에 붙여 띄운다
    funEl.classList.toggle('pinned', faceEl.getBoundingClientRect().top < 0);
    holdFun(c.ms);
  }
  function holdFun(ms) {
    clearTimeout(funTimer);
    funTimer = setTimeout(hideFun, ms);
  }
  function hideFun() {
    clearTimeout(funTimer);
    funTimer = 0;
    funEl.hidden = true;
    funEl.replaceChildren();
  }
  /** 하루 한 번, 인터넷이 될 때 서버 기록으로 횟수를 맞춘다(기록 쪽을 끄면 하지 않는다) */
  function syncFun() {
    if (!mealsReady || !staff.length || !funConfig(settings).record) return;
    fun.sync({ date, staffIds: staff.map((s) => s.id), todayMeals: () => meals, dateNow: () => date });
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
      gridEl.scrollTo({ top: 0, behavior: 'smooth' }); // 태블릿에서는 이름 칸만 따로 넘어간다
    }, IDLE_RESET_MS);
  }

  /** 이미 기록한 이름을 다시 눌렀을 때: 기록 취소 또는 닫기 */
  function showAgain(s, m) {
    const left = CANCEL_MINUTES * 60 * 1000 - (Date.now() - m.checkedAt.getTime());
    const canCancel = left > 0;
    const log = historyOf(s.id, m);
    let t;
    const close = openModal(
      h('div.k-again',
        h('div.seal', { 'aria-hidden': 'true' }, sealName(s.name)),
        h('p.k-again-name', `${s.name} ${honorOf(s.type)}`),
        h('p.k-again-msg', `${timeStr(m.checkedAt)}에 기록했습니다`),
        log ? h('ol.k-again-log', { 'aria-label': '오늘 확인하고 취소한 시각' },
          log.map(([k, tm]) => h('li', { class: k }, h('span.k-log-time', timeStr(tm)), logWord(k)))) : null,
        canCancel ? null : h('p.k-again-note', `기록한 지 ${CANCEL_MINUTES}분이 지나 여기서는 취소할 수 없습니다. 관리자에게 알려 주세요.`),
        h('div.k-again-actions',
          h('button.btn.k-close', { onclick: () => close() }, '닫기'),
          canCancel ? h('button.btn.k-cancel', { onclick: () => { close(); cancel(s, m); } }, '기록 취소') : null)),
      { onClose: () => clearTimeout(t) });
    // 취소할 수 있는 시간이 끝나면 창도 닫는다(그 뒤 누르면 서버가 받지 않는다)
    t = setTimeout(close, canCancel ? Math.min(AGAIN_MS, left) : AGAIN_MS);
  }

  /** 기록 취소. 인터넷이 끊겨도 화면에서는 바로 지워지고 연결되면 올라가므로 기다리지 않는다 */
  function cancel(s, m) {
    // 끊긴 채 취소하고 취소 가능 시간이 지난 뒤 연결되면 서버가 거절한다. 그때는 기록이 되살아나므로 알린다.
    Promise.resolve().then(() => store.cancelMeal(m))
      .catch((e) => toast(/permission/.test(String(e && e.code))
        ? `${s.name} 기록 취소가 늦게 전달되어 서버가 받지 않았습니다. 관리자에게 취소를 부탁하세요.`
        : `${s.name}: ${friendlyError(e)}`, 'error', 8000));
    toast(`${s.name} 기록을 취소했습니다.`);
  }

  return () => {
    roomObs.disconnect();
    gridObs.disconnect();
    clearTimeout(moreTimer);
    unsubStaff(); unsubSettings(); unsubMeals(); unsubCancels();
    clearInterval(timer);
    clearTimeout(resetTimer);
    clearTimeout(funTimer);
    mascot.stop();
    window.removeEventListener('online', onNet);
    window.removeEventListener('offline', onNet);
    document.removeEventListener('visibilitychange', onVis);
    document.removeEventListener('pointerdown', keepAwake);
    clearInterval(awakeTimer);
    const lock = wakeLock; wakeLock = null;
    if (lock) lock.release().catch(() => {});
    document.title = '교직원 급식 확인';
  };
}
