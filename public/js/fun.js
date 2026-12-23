// 체크 화면 재미 요소: 이름을 눌러 기록한 뒤 칠판 자리에 몇 초 동안 쪽지, 놀이, 기록을 보여 준다.
// 식사 기록에는 손대지 않는다. 기록이 먼저 되고 재미 요소는 그 뒤에 덤으로 뜬다.
// 글과 그림은 이 파일과 fun-words.js에 있어 인터넷이 끊겨도 나온다.
// 사람마다 횟수, 도장 인보, 반찬 도감, 놀이 점수는 이 태블릿(localStorage)에 둔다.
// 인터넷이 될 때 하루 한 번 서버 기록으로 횟수를 맞추고, 끊긴 동안에는 태블릿이 센 값으로 이어 간다.
import { h, shiftDate, isWeekend, parseDate, honorOf, isWalkInId } from './util.js';
import * as W from './fun-words.js';
import { WISHES, SEALS, sealSvg, blankSvg } from './seals.js';

const SHOW_MS = 6500; // 보통 쪽지가 떠 있는 시간
const BIG_MS = 9000; // 달성 축하
const GAME_MS = 10000; // 가위바위보를 고르기를 기다리는 시간
const AFTER_PLAY_MS = 5000; // 가위바위보 결과를 보여 주는 시간
const SEAL_ASK_MS = 12000; // 행운 도장: 마음을 고르기를 기다리는 시간
const SEAL_MS = 11000; // 행운 도장: 찍힌 도장과 뜻풀이를 보여 주는 시간
const TALLY_MIN = 5; // 오늘 고른 사람이 이만큼 모여야 '오늘 많이 고른 마음'을 보인다(누가 골랐는지 짐작하지 못하게)
const SURPRISE = 0.2; // 오늘의 종류 대신 다른 종류가 깜짝 나올 확률
const WINDOW_DAYS = 35; // 연속 급식을 셀 때 서버에서 읽는 날수

/** 관리 화면 설정(settings.fun). 저장된 적이 없으면 모두 켠 것으로 본다. */
export function funConfig(settings = {}) {
  const f = settings.fun || {};
  const on = f.on !== false;
  return { on, cookie: on && f.cookie !== false, game: on && f.game !== false, record: on && f.record !== false };
}

// ── 무작위 ──
function hash(s) {
  let x = 2166136261;
  for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); }
  return x >>> 0;
}
/** 같은 씨앗이면 같은 순서가 나오는 난수(날짜별 종류, 사람별 문구 순서에 쓴다) */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffled(n, r) {
  const a = [...Array(n).keys()];
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const rand = (n) => Math.floor(Math.random() * n);
const pick = (arr) => arr[rand(arr.length)];
const fill = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => (o[k] == null ? '' : o[k]));

// ── 종류와 오늘의 종류 ──
const KINDS = {
  cookie: { group: 'cookie', label: '🥠 오늘의 포춘쿠키' },
  stamp: { group: 'game', label: '행운 도장' },
  side: { group: 'game', label: '🍱 반찬 도감 뽑기' },
  rps: { group: 'game', label: '✊ 밥알이와 가위바위보' },
  record: { group: 'record', label: '📒 이달의 기록' },
};
const THEMES = ['cookie', 'stamp', 'record', 'side', 'rps', 'mix'];
const TAGS = {
  stamp: '오늘은 행운 도장 날',
  cookie: '🥠 오늘은 포춘쿠키 날',
  record: '📒 오늘은 이달의 기록 날',
  side: '🍱 오늘은 반찬 도감 뽑기 날',
  rps: '✊ 오늘은 밥알이와 가위바위보 날',
  mix: '🎲 오늘은 무엇이 나올지 몰라요',
};

/** 2026-01-05(월)부터 센 평일 번호 */
function weekdayNo(date) {
  const { y, m, d } = parseDate(date);
  const days = Math.floor((Date.UTC(y, m - 1, d) - Date.UTC(2026, 0, 5)) / 864e5);
  const w = Math.floor(days / 7);
  return w * 5 + Math.min(days - w * 7, 4);
}
/**
 * 평일 여섯 날을 한 묶음으로, 묶음마다 종류 순서를 섞는다.
 * 그래서 한 종류가 이틀 연달아 나오지 않고, 몇 주 지나도 고르게 돌아간다.
 */
function cycleOrder(c) {
  const order = (k) => shuffled(THEMES.length, rng(hash('theme:' + k)));
  const cur = order(c);
  if (cur[0] === order(c - 1)[THEMES.length - 1]) [cur[0], cur[1]] = [cur[1], cur[0]];
  return cur.map((i) => THEMES[i]);
}
function enabledKinds(cfg) {
  return Object.keys(KINDS).filter((k) => cfg[KINDS[k].group]);
}
/** 오늘의 종류. 관리 화면에서 끈 종류는 켜 둔 종류로 바꾼다. 다 껐으면 null */
export function dayPlan(date, settings) {
  const cfg = funConfig(settings);
  const kinds = enabledKinds(cfg);
  if (!kinds.length) return null;
  const n = weekdayNo(date);
  const c = Math.floor(n / THEMES.length);
  let theme = cycleOrder(c)[n - c * THEMES.length];
  if (theme === 'mix' ? kinds.length < 2 : !kinds.includes(theme)) theme = kinds[hash('alt:' + date) % kinds.length];
  return { theme, kinds, cfg };
}

function svgSpan(cls, html) {
  const el = h('span' + cls);
  el.innerHTML = html; // 고정된 그림이라 사용자 입력이 섞이지 않는다
  return el;
}

/** 칠판 제목 아래 '오늘은 ○○ 날' 표시. 재미 요소를 다 껐으면 null */
export function dayTag(date, settings) {
  const plan = dayPlan(date, settings);
  if (!plan) return null;
  return TAGS[plan.theme];
}

// ── 오늘이 무슨 날인지(학사일정, 기념일, 급식 없는 날 앞뒤, 요일, 달) ──
const ymd = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const LINE_RE = /^(?:(\d{4})\s*[-./년]\s*)?(\d{1,2})\s*[-./월]\s*(\d{1,2})\s*일?(?:\s*[~∼〜]\s*(?:(\d{4})\s*[-./년]\s*)?(?:(\d{1,2})\s*[-./월]\s*)?(\d{1,2})\s*일?)?\s*[:·,)-]?\s*(.+)$/;

/** 학사일정 글(한 줄에 하나: '12-24 방학식', '12-15~12-19 기말고사', '2027-03-02 개학')에서 오늘 일정 이름들 */
export function eventsOn(date, text) {
  const { y } = parseDate(date);
  const out = [];
  for (const raw of String(text || '').split(/\r?\n/)) {
    const m = raw.trim().match(LINE_RE);
    if (!m) continue;
    const [, y1, m1, d1, y2, m2, d2, name] = m;
    const sm = Number(m1); const sd = Number(d1);
    const em = Number(m2 || m1); const ed = Number(d2 || d1);
    if (!(sm >= 1 && sm <= 12 && sd >= 1 && sd <= 31 && em >= 1 && em <= 12 && ed >= 1 && ed <= 31)) continue;
    for (const yy of y1 ? [Number(y1)] : [y, y - 1]) {
      const from = ymd(yy, sm, sd);
      let ty = y2 ? Number(y2) : yy;
      let to = ymd(ty, em, ed);
      if (!y2 && to < from) { ty += 1; to = ymd(ty, em, ed); }
      if (date >= from && date <= to) { out.push(name.trim().slice(0, 30)); break; }
    }
  }
  return out;
}

/** 오늘에 맞는 쪽지 묶음들(앞에 있을수록 먼저 고른다) */
function contexts(date, settings) {
  const out = [];
  const name = eventsOn(date, settings.schoolEvents)[0];
  if (name) {
    const cat = W.EVENTS.find((c) => c.test.test(name));
    out.push(cat
      ? { type: 'event', key: 'e:' + cat.id, label: name, lines: cat.lines }
      : { type: 'event', key: 'e:generic', label: name, lines: W.EVENT_GENERIC.map((s) => fill(s, { name })) });
  }
  const sp = W.SPECIAL[date.slice(5)];
  if (sp) out.push({ type: 'special', key: 's:' + date.slice(5), label: sp.label, lines: sp.lines });
  // 급식 없는 날(관리 화면 설정)로 방학 앞뒤를 알아낸다
  const off = new Set(settings.noMealDays || []);
  if (off.size) {
    const run = (dir) => {
      let n = 0;
      let x = date;
      for (let i = 0; i < 90; i++) {
        x = shiftDate(x, dir);
        if (isWeekend(x)) continue;
        if (!off.has(x)) break;
        n++;
      }
      return n;
    };
    const after = run(1);
    const tomorrow = shiftDate(date, 1);
    if (after >= 3) out.push({ type: 'break', key: 'b:eve', label: '당분간 급식 쉼', lines: W.BREAK.eve });
    else if (after >= 1 && !isWeekend(tomorrow) && off.has(tomorrow)) out.push({ type: 'break', key: 'b:off', label: '내일은 급식 없음', lines: W.BREAK.off });
    if (run(-1) >= 3) out.push({ type: 'break', key: 'b:back', label: '오랜만의 급식', lines: W.BREAK.back });
  }
  const { m, dow } = parseDate(date);
  if (W.WEEKDAY[dow]) out.push({ type: 'week', key: 'w' + dow, label: null, lines: W.WEEKDAY[dow] });
  if (W.MONTHS[m]) out.push({ type: 'month', key: 'm' + m, label: null, lines: W.MONTHS[m] });
  return out;
}
const CTX_CHANCE = { event: 0.7, special: 0.6, break: 0.6, week: 0.3, month: 0.2 };

// ── 저장(이 태블릿) ──
function blank() {
  return { v: 1, asOf: null, synced: null, month: null, total: {}, mon: {}, streak: {}, monthDays: 0, monAll: 0, all: 0, play: {} };
}

export function createFun(store) {
  const KEY = `lunch-fun-${store.mode}-v1`;
  let t;
  try { t = JSON.parse(localStorage.getItem(KEY)); } catch { t = null; }
  if (!t || t.v !== 1) t = blank();
  let syncing = false;
  // 체험 모드에서만: 주소에 ?demo&play=stamp처럼 적으면 날짜와 상관없이 그 종류만 나온다(확인용)
  const asked = store.mode === 'demo' ? new URLSearchParams(location.search).get('play') : null;
  const only = asked && Object.hasOwn(KINDS, asked) ? asked : null;
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(t)); } catch { /* 저장 공간 없음: 이번 값만 잃는다 */ } };
  const play = (id) => t.play[id] || (t.play[id] = {});

  /** 날짜가 바뀌었는데 어제 기록을 모르면(앱을 껐다 켬 등) 그대로 날짜만 옮긴다. 다음 동기화 때 맞춰진다. */
  function setDay(date) {
    if (t.asOf === date) return;
    t.asOf = date;
    const ym = date.slice(0, 7);
    if (t.month !== ym) { t.month = ym; t.mon = {}; t.monAll = 0; t.monthDays = 0; }
    save();
  }

  /** 체크 화면이 켜진 채 날짜가 바뀔 때: 어제 기록을 횟수에 더한다(인터넷 없이도 이어서 센다) */
  function rollDay(prev, next, list, staffIds) {
    if (t.asOf === prev && list.length) {
      const ate = new Set(list.map((m) => m.staffId).filter((id) => !isWalkInId(id)));
      for (const id of staffIds) t.streak[id] = ate.has(id) ? (t.streak[id] || 0) + 1 : 0;
      for (const id of ate) { t.total[id] = (t.total[id] || 0) + 1; t.mon[id] = (t.mon[id] || 0) + 1; }
      t.monthDays += 1;
      t.monAll += list.length;
      t.all += list.length;
    }
    setDay(next);
  }

  /**
   * 하루 한 번, 인터넷이 될 때 서버 기록으로 횟수를 맞춘다.
   * 통산 횟수는 사람마다 개수만 세고(문서를 읽지 않음), 이번 달과 연속 급식은 최근 5주 기록을 읽는다.
   */
  async function sync({ date, staffIds, todayMeals, dateNow }) {
    if (syncing || t.synced === date || !staffIds.length) return;
    if (navigator.onLine === false) return;
    syncing = true;
    try {
      const month = date.slice(0, 7);
      const back = shiftDate(date, -WINDOW_DAYS);
      const from = back < `${month}-01` ? back : `${month}-01`;
      const [rows, counts, all] = await Promise.all([
        store.getMealsInRange(from, shiftDate(date, -1)),
        Promise.all(staffIds.map((id) => store.countMeals(id))),
        store.countMeals(),
      ]);
      if (dateNow() !== date) return;
      // 서버 개수에는 오늘 이미 올라간 기록이 들어 있다. '오늘 전까지'로 맞춘다.
      const today = todayMeals();
      const upped = (id) => { const m = today.get(id); return m && !m.pending ? 1 : 0; };
      const total = {};
      staffIds.forEach((id, i) => { total[id] = Math.max(0, counts[i] - upped(id)); });
      const todayUp = [...today.values()].filter((m) => !m.pending).length;
      const days = [...new Set(rows.map((r) => r.date))].sort();
      const ate = new Map();
      const mon = {};
      let monAll = 0;
      for (const r of rows) {
        if (!ate.has(r.staffId)) ate.set(r.staffId, new Set());
        ate.get(r.staffId).add(r.date);
        if (r.date.startsWith(month)) { monAll++; mon[r.staffId] = (mon[r.staffId] || 0) + 1; }
      }
      const streak = {};
      for (const id of staffIds) {
        const mine = ate.get(id);
        let k = 0;
        for (let i = days.length - 1; i >= 0 && mine && mine.has(days[i]); i--) k++;
        streak[id] = k;
      }
      Object.assign(t, {
        asOf: date, synced: date, month, total, mon, streak, monAll,
        monthDays: days.filter((d) => d.startsWith(month)).length,
        all: Math.max(0, all - todayUp),
      });
      save();
    } catch (e) {
      console.warn('[fun sync]', e && e.code, e && e.message); // 끊겼으면 다음에 다시 한다
    } finally {
      syncing = false;
    }
  }

  /** 같은 사람에게는 목록을 다 돌 때까지 같은 문구를 다시 주지 않는다 */
  function nextOf(id, key, pool) {
    if (!id) return pick(pool);
    const p = play(id);
    const k = p.k || (p.k = {});
    const n = k[key] || 0;
    k[key] = n + 1;
    const len = pool.length;
    const order = (c) => shuffled(len, rng(hash(`${id}|${key}|${c}`)));
    const c = Math.floor(n / len);
    const cur = order(c);
    if (n % len === 0 && c > 0 && len > 1 && cur[0] === order(c - 1)[len - 1]) [cur[0], cur[1]] = [cur[1], cur[0]];
    // 오래된 열쇠는 지워서 저장 공간이 늘지 않게 한다(달·날짜별 열쇠)
    const keys = Object.keys(k);
    if (keys.length > 40) keys.slice(0, keys.length - 40).forEach((x) => { if (x !== 'g') delete k[x]; });
    return pool[cur[n % len]];
  }
  /** 오늘 마음마다 몇 명이 골랐는지. 이름은 남기지 않고 수만 센다. */
  function tallyOf(date) {
    if (!t.wish || t.wish.date !== date) t.wish = { date, n: {} };
    return t.wish.n;
  }
  /**
   * 고른 마음의 도장 한 점을 찍는다. 그 마음의 네 점을 다 모을 때까지는 없는 도장만 나온다.
   * p.seals: { 도장 id: 받은 횟수 }, p.sealDay: 오늘 이미 받은 도장(취소하고 다시 기록해도 하루 한 점)
   */
  function drawSeal(id, wishId, date) {
    const pool = SEALS.filter((x) => x.wish === wishId);
    const tally = tallyOf(date);
    tally[wishId] = (tally[wishId] || 0) + 1;
    if (!id) { save(); return { seal: pick(pool), isNew: false }; }
    const p = play(id);
    const got = p.seals || (p.seals = {});
    const least = Math.min(...pool.map((x) => got[x.id] || 0));
    const seal = pick(pool.filter((x) => (got[x.id] || 0) === least));
    got[seal.id] = least + 1;
    p.sealDay = { date, id: seal.id };
    save();
    return { seal, isNew: least === 0 };
  }

  /** 이번 달 놀이 점수(가위바위보) */
  function monthPlay(id) {
    const p = play(id);
    if (p.ym !== t.month) { p.ym = t.month; p.rw = 0; }
    return p;
  }

  // ── 카드 만들기 ──
  function stats(id, order, guest) {
    return {
      known: !guest && !!t.synced,
      order,
      n: (t.total[id] || 0) + 1,
      mon: (t.mon[id] || 0) + 1,
      days: t.monthDays + 1,
      streak: (t.streak[id] || 0) + 1,
      school: t.all + order,
      monSchool: t.monAll + order,
    };
  }

  function milestone(st) {
    if (st.known) {
      const line = W.MILESTONE_TOTAL[st.n] || (st.n >= 100 && st.n % 100 === 0 ? fill(W.MILESTONE_TOTAL_DEFAULT, { n: st.n }) : null);
      if (line) return { art: st.n === 777 ? '🎰' : st.n === 1004 ? '😇' : '🎉', main: st.n === 1 ? '첫 급식 기록!' : `${st.n}번째 급식 달성!`, sub: line };
      if (W.MILESTONE_STREAK[st.streak]) return { art: '🔥', main: `${st.streak}일 연속 급식!`, sub: W.MILESTONE_STREAK[st.streak] };
    }
    if (st.order === 1) return { art: '🥇', main: '오늘 첫 손님!', sub: pick(W.FIRST_GUEST) };
    if (W.ORDER_LUCKY.includes(st.order)) return { art: '🎊', main: `오늘 ${st.order}번째 손님!`, sub: '딱 맞춰 오셨어요. 오늘의 행운 번호입니다.' };
    if (t.synced) {
      if (st.school >= 1000 && (st.school % 1000 === 0 || [1004, 1234, 2026, 7777].includes(st.school)) || st.school === 777) {
        return { art: '🏆', main: `우리 학교 ${st.school}번째 급식!`, sub: '이 앱에 쌓인 식판 가운데 기념할 번호입니다. 축하합니다!' };
      }
      if (st.monSchool >= 500 && st.monSchool % 500 === 0) {
        return { art: '🏅', main: `이번 달 우리 학교 ${st.monSchool}번째 식판!`, sub: '이번 달 급식실의 기념 손님입니다.' };
      }
    }
    return null;
  }

  function luckyLine() {
    const parts = [`행운의 숫자 ${1 + rand(99)}`, `행운의 물건 ${pick(W.LUCKY_ITEMS)}`, `행운의 색 ${pick(W.LUCKY_COLORS)}`];
    parts.splice(rand(3), 1);
    return parts.join(' · ');
  }

  const makers = {
    cookie(s, { id, guest, date, settings }) {
      if (guest) return { art: '🥠', main: pick(W.GUEST), sub: luckyLine() };
      for (const c of contexts(date, settings)) {
        if (Math.random() < CTX_CHANCE[c.type]) return { art: '🥠', main: nextOf(id, c.key, c.lines), sub: luckyLine() };
      }
      return { art: '🥠', main: nextOf(id, 'g', W.FORTUNES), sub: luckyLine() };
    },

    // 행운 도장: 오늘 필요한 마음을 고르면 그 마음을 담은 전통 문양 도장이 찍히고, 뜻풀이가 나온다.
    stamp(s, { id, date, hold }) {
      const art = h('span.fun-seal');
      const mainEl = h('p.fun-main', '오늘 나에게 필요한 마음은?');
      const subEl = h('p.fun-sub', '하나 고르면 그 마음을 담은 옛 문양 도장을 찍어 드립니다.');
      const act = h('div.fun-act');
      const show = ({ seal, isNew }, again) => {
        const wish = WISHES.find((w) => w.id === seal.wish);
        const got = (id && play(id).seals) || {};
        const mine = SEALS.filter((x) => x.wish === wish.id);
        const have = SEALS.filter((x) => got[x.id]).length;
        const setDone = isNew && mine.every((x) => got[x.id]);
        const allDone = isNew && have === SEALS.length;
        art.className = `fun-seal${again ? '' : ' press'}`;
        art.innerHTML = sealSvg(seal); // 고정된 그림이라 사용자 입력이 섞이지 않는다
        if (!again) art.append(h('span.fun-seal-stone', { 'aria-hidden': 'true' }));
        mainEl.replaceWith(h('p.fun-main.fun-seal-main', h('strong', seal.n), seal.mean));
        // 오늘 많이 고른 마음(이름 없이 수만)
        const tally = tallyOf(date);
        const sum = Object.values(tally).reduce((x, y) => x + y, 0);
        const same = tally[wish.id] || 0;
        const notes = [
          again ? '오늘 이미 받은 도장입니다.' : null,
          allDone ? `도장 ${SEALS.length}점을 모두 모아 인보를 완성하셨습니다!`
            : setDone ? `${wish.n} 도장 네 점을 다 모으셨습니다!` : null,
          sum >= TALLY_MIN && same > 1 ? `오늘 ${sum}명 가운데 ${same}명이 ${wish.n}${wish.obj} 골랐습니다.` : null,
        ].filter(Boolean);
        subEl.textContent = seal.why;
        subEl.classList.add('fun-seal-why');
        if (notes.length) subEl.after(h('p.fun-sub.fun-seal-note', notes.join(' ')));
        if (id) {
          act.className = 'fun-act fun-book';
          act.replaceChildren(
            h('div.fun-book-row', mine.map((x) => {
              const cell = svgSpan('.fun-book-cell', got[x.id] ? sealSvg(x) : blankSvg(x.wish));
              if (x === seal) cell.classList.add('now');
              return cell;
            })),
            h('p.fun-book-cap', `${wish.n} ${mine.filter((x) => got[x.id]).length}/${mine.length} · 내 인보 ${have}/${SEALS.length}`));
        } else act.remove();
      };
      const old = id && play(id).sealDay;
      const oldSeal = old && old.date === date && SEALS.find((x) => x.id === old.id);
      if (oldSeal) {
        // 카드 틀에 붙은 뒤에 바꿔 그린다
        queueMicrotask(() => show({ seal: oldSeal, isNew: false }, true));
        return { artNode: art, mainEl, subEl, actions: act, ms: SEAL_MS };
      }
      art.innerHTML = blankSvg('calm');
      act.classList.add('fun-wishes');
      act.append(...WISHES.map((w) => h('button.fun-wish', {
        type: 'button',
        onclick: (e) => {
          e.stopPropagation();
          show(drawSeal(id, w.id, date));
          hold(SEAL_MS);
        },
      }, h('strong', w.n), h('span', w.hint))));
      return { artNode: art, mainEl, subEl, actions: act, ms: SEAL_ASK_MS };
    },

    side(s, { id, guest }) {
      const roll = Math.random();
      const r = roll < 0.05 ? 2 : roll < 0.3 ? 1 : 0;
      const pool = W.SIDES.map((x, i) => i).filter((i) => W.SIDES[i].r === r);
      const p = guest ? { s: [] } : play(id);
      const got = p.s || (p.s = []);
      const fresh = pool.filter((i) => !got.includes(i));
      const i = fresh.length && Math.random() < 0.6 ? pick(fresh) : pick(pool);
      const item = W.SIDES[i];
      const isNew = !got.includes(i);
      if (isNew) got.push(i);
      if (!guest) save();
      const all = W.SIDES.length;
      const book = guest ? '' : got.length === all && isNew ? ' · 반찬 도감을 다 모으셨어요!' : ` · 도감 ${got.length}/${all}${isNew ? ' · 새 반찬!' : ''}`;
      return {
        art: item.e,
        main: `오늘의 반찬 ${item.n}${r ? ` (${W.RARITY[r]})` : ''}`,
        sub: item.t + book,
        big: r === 2,
      };
    },

    rps(s, { id, guest, hold }) {
      const mainEl = h('p.fun-main', pick(W.RPS.ask));
      const subEl = h('p.fun-sub', '고르지 않으면 잠시 뒤 저절로 닫힙니다.');
      const act = h('div.fun-act');
      const hands = W.RPS_HANDS.map((hand, me) => h('button.fun-hand', {
        type: 'button', 'aria-label': hand.n,
        onclick: (e) => {
          e.stopPropagation();
          const bob = rand(3);
          // 0 바위, 1 가위, 2 보: 바위는 가위를, 가위는 보를, 보는 바위를 이긴다
          const res = me === bob ? 'draw' : (me + 1) % 3 === bob ? 'win' : 'lose';
          let score = '';
          if (!guest && res === 'win') {
            const p = monthPlay(id);
            p.rw = (p.rw || 0) + 1;
            save();
            score = ` · 이번 달 ${p.rw}승`;
          }
          mainEl.textContent = pick(W.RPS[res]);
          subEl.textContent = `${guest ? '손님' : '선생님'} ${hand.e} ${hand.n} · 밥알이 ${W.RPS_HANDS[bob].e} ${W.RPS_HANDS[bob].n}${score}`;
          act.replaceChildren(h('span.fun-rps-bob', W.RPS_HANDS[bob].e));
          hold(AFTER_PLAY_MS);
        },
      }, hand.e));
      act.append(...hands);
      return { art: '🍚', mainEl, subEl, actions: act, ms: GAME_MS };
    },

    record(s, { st, guest }) {
      if (guest) return { art: '📒', main: `오늘 ${st.order}번째로 오셨어요.`, sub: pick(W.GUEST) };
      const facts = [`오늘 ${st.order}번째로 오셨어요.`];
      if (st.known) {
        facts.push(`이번 달 ${st.mon}번째 급식이에요.`);
        if (st.n > 1) facts.push(`이 앱으로 기록한 ${st.n}번째 급식이에요.`);
        if (st.streak >= 3) facts.push(`${st.streak}일 연속으로 급식을 드셨어요.`);
        if (st.days >= 3 && st.mon >= st.days) facts.push(`이번 달 급식 ${st.days}일, 하루도 안 빠지셨어요.`);
        else if (st.days >= 3) facts.push(`이번 달 급식일 ${st.days}일 가운데 ${st.mon}일 드셨어요.`);
        facts.push(`이번 달 우리 학교 ${st.monSchool}번째 식판이에요.`);
      }
      return { art: '📒', main: pick(facts), sub: pick(W.RECORD_TAILS) };
    },
  };

  /**
   * 기록한 사람에게 보여 줄 카드. 재미 요소를 다 껐으면 null.
   * order: 오늘 몇 번째로 기록했는지(이 사람 포함), hold(ms): 카드가 떠 있는 시간을 다시 정한다
   */
  function card(s, { date, settings, order, hold }) {
    const plan = dayPlan(date, settings);
    if (!plan) return null;
    setDay(date);
    const guest = !!s.walkIn || isWalkInId(s.id);
    const id = guest ? null : s.id;
    const st = stats(s.id, order, guest);
    const ctx = contexts(date, settings).find((c) => c.label);
    const who = `${s.name} ${honorOf(s.type)}`;

    let kind;
    let spec = plan.cfg.record && !only ? milestone(st) : null;
    if (spec) {
      kind = 'milestone';
      spec.big = true;
      spec.label = '🎉 축하합니다';
    } else {
      kind = plan.theme === 'mix' ? pick(plan.kinds) : plan.theme;
      if (plan.kinds.length > 1 && Math.random() < SURPRISE) kind = pick(plan.kinds.filter((k) => k !== kind));
      if (only) kind = only;
      spec = makers[kind](s, { id, guest, date, settings, plan, st, hold });
      spec.label = KINDS[kind].label;
    }

    const artEl = spec.artNode || h('span.fun-emoji', spec.art);
    const mainEl = spec.mainEl || h('p.fun-main', spec.main);
    if ([...mainEl.textContent].length > 24) mainEl.classList.add('long');
    const subEl = spec.subEl || (spec.sub ? h('p.fun-sub', spec.sub) : null);
    const el = h('div.fun-card', { class: `fun-${kind}${spec.big ? ' fun-big' : ''}` },
      h('div.fun-art', artEl),
      h('div.fun-text',
        h('p.fun-kicker', [who, spec.label, ctx && ctx.label].filter(Boolean).join(' · ')),
        mainEl, subEl),
      spec.actions || null,
      spec.big ? dust() : null);
    return { el, ms: spec.ms || (spec.big ? BIG_MS : SHOW_MS) };
  }

  /** 축하 카드에 흩날리는 분필 가루 */
  function dust() {
    return h('div.fun-dust', { 'aria-hidden': 'true' }, Array.from({ length: 14 }, (_, i) => h('span', {
      style: { left: `${4 + i * 7 + rand(5)}%`, animationDelay: `${(rand(90) / 100).toFixed(2)}s`, color: W.DUST_COLORS[i % 4] },
    }, i % 3 ? '✦' : '★')));
  }

  return { card, rollDay, sync, setDay };
}
