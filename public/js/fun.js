// 체크 화면 재미 요소: 이름을 눌러 기록한 뒤 칠판 자리에 몇 초 동안 쪽지, 놀이, 기록을 보여 준다.
// 식사 기록에는 손대지 않는다. 기록이 먼저 되고 재미 요소는 그 뒤에 덤으로 뜬다.
// 글과 그림은 이 파일과 fun-words.js에 있어 인터넷이 끊겨도 나온다.
// 사람마다 횟수, 반찬 도감, 놀이 점수와 투표는 이 태블릿(localStorage)에 둔다.
// 인터넷이 될 때 하루 한 번 서버 기록으로 횟수를 맞추고, 끊긴 동안에는 태블릿이 센 값으로 이어 간다.
import { h, shiftDate, isWeekend, parseDate, honorOf, isWalkInId } from './util.js';
import * as W from './fun-words.js';
import { GIFTS, riceSvg } from './rice.js';
import { FRIENDS, friendSvg, ICONS, BOWL, POT } from './friends.js';

const SHOW_MS = 6500; // 보통 쪽지가 떠 있는 시간
const BIG_MS = 9000; // 달성 축하
const GAME_MS = 10000; // 가위바위보를 고르기를 기다리는 시간
const AFTER_PLAY_MS = 5000; // 가위바위보 결과를 보여 주는 시간
const RESULT_MS = 8000; // 밸런스 게임, 5초 도전 결과를 보여 주는 시간
const FRIEND_EVERY = 5; // 급식 몇 번마다 새 반찬 친구를 만나는지
const PAL_LEVELS = [1, 2, 4, 5, 7]; // 밥알이가 선물을 이만큼 받을 때마다 친구가 한 명씩 놀러 온다
const CUP_SWAPS = 5; // 친구 찾기: 그릇을 섞는 횟수
const CUP_MS = 340; // 친구 찾기: 한 번 섞는 시간
const CATCH_MS = 6000; // 친구 잡기: 놀이 시간
const VOTES_MIN = 5; // 밸런스 게임은 이만큼 고른 뒤부터 비율을 보인다(누가 골랐는지 짐작하지 못하게)
const FIVE_MAX = 9900; // 5초 도전: 이때까지 멈추지 않으면 끝낸다
const FIVE_HIDE = 2000; // 5초 도전: 이때부터 숫자를 가린다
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
  balance: { group: 'game', label: '⚖️ 오늘의 밸런스 게임' },
  five: { group: 'game', label: '⏱️ 5초 도전' },
  grow: { group: 'game', label: '🍚 밥알이 키우기' },
  cups: { group: 'game', label: '🥣 친구 찾기' },
  catch: { group: 'game', label: '👆 친구 잡기' },
  side: { group: 'game', label: '🍱 반찬 도감 뽑기' },
  rps: { group: 'game', label: '✊ 밥알이와 가위바위보' },
  record: { group: 'record', label: '📒 이달의 기록' },
};
// 반찬 도감과 가위바위보는 따로 날을 두지 않고 '무엇이 나올지 모르는 날'과 깜짝 카드로 나온다
const THEMES = ['cookie', 'balance', 'five', 'record', 'cups', 'grow', 'catch', 'mix'];
// 하루에 한 번만 하는 놀이. 기록을 취소하고 다시 눌러도 또 나오지 않는다(취소를 부추기지 않게).
const ONCE = new Set(['side', 'rps', 'cups', 'catch']);
const TAGS = {
  balance: '⚖️ 오늘은 밸런스 게임 날',
  five: '⏱️ 오늘은 5초 도전 날',
  grow: '🍚 오늘은 밥알이 키우는 날',
  cookie: '🥠 오늘은 포춘쿠키 날',
  record: '📒 오늘은 이달의 기록 날',
  cups: '🥣 오늘은 친구 찾기 날',
  catch: '👆 오늘은 친구 잡기 날',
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
 * 평일을 종류 수(THEMES)만큼씩 한 묶음으로, 묶음마다 종류 순서를 섞는다.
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

const iconSpan = (name) => svgSpan('.fun-pic', ICONS[name]);
const palSpan = (i, shade) => svgSpan('.fun-pal', friendSvg(i, shade));

/**
 * 반찬 친구 모으기. 급식 FRIEND_EVERY번마다 한 명씩 만나고, 만나는 차례는 사람마다 다르다.
 * 통산 횟수만으로 정해지므로 태블릿을 바꾸거나 기록을 취소했다 다시 해도 결과가 같다.
 */
export function friendsOf(id, n) {
  const order = shuffled(FRIENDS.length, rng(hash('friend:' + id)));
  const got = Math.min(order.length, 1 + Math.floor(n / FRIEND_EVERY));
  return {
    list: order.slice(0, got),
    newest: order[got - 1],
    next: got < order.length ? order[got] : null,
    filled: n % FRIEND_EVERY,
    left: FRIEND_EVERY - (n % FRIEND_EVERY),
    fresh: n > 0 && n % FRIEND_EVERY === 0 && n / FRIEND_EVERY < order.length,
  };
}
/** 오늘 밥알이 곁에 놀러 온 친구들. 날마다 다른 친구가 온다 */
export function palsOf(date, g) {
  if (!g) return [];
  const n = PAL_LEVELS.filter((l) => g.level >= l).length;
  return shuffled(FRIENDS.length, rng(hash('pals:' + date))).slice(0, n);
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

/** 밥알이 몸 크기(1이 다 자란 크기). 한 숟갈마다 조금씩 커진다 */
export const growScale = (g) => (g ? (0.5 + 0.5 * g.size).toFixed(3) : '1');

/** 그날의 밸런스 게임 질문. 평일마다 다르고, 목록을 다 돌면 순서를 새로 섞는다 */
function questionOf(date) {
  const n = weekdayNo(date);
  const len = W.BALANCE.length;
  const c = Math.floor(n / len);
  const [title, a, b] = W.BALANCE[shuffled(len, rng(hash('balance:' + c)))[n - c * len]];
  return { title, opts: [a, b] };
}

/** changed: 투표나 5초 기록이 바뀌었을 때 부른다 */
export function createFun(store, changed = () => {}) {
  const KEY = `lunch-fun-${store.mode}-v1`;
  let t;
  try { t = JSON.parse(localStorage.getItem(KEY)); } catch { t = null; }
  t = t && t.v === 1 ? { ...blank(), ...t } : blank(); // 빠진 칸이 있어도 채워서 쓴다
  let syncing = false;
  // 체험 모드에서만: 주소에 ?demo&play=balance처럼 적으면 날짜와 상관없이 그 종류만 나온다(확인용)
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
  /** 오늘의 밸런스 게임 표. 누가 무엇을 골랐는지는 그 사람 칸에만 두고, 화면에는 비율만 보인다. */
  function votesOf(date) {
    if (!t.vote || t.vote.date !== date) t.vote = { date, n: [0, 0] };
    return t.vote.n;
  }
  const percent = ([a, b]) => { const x = Math.round((a / (a + b)) * 100); return [x, 100 - x]; };
  /** 오늘의 5초 도전 기록(1/100초). 이름 없이 숫자만, 5초에 가까운 차례로 둔다. */
  function fivesOf(date) {
    if (!t.five || t.five.date !== date || !t.five.r) t.five = { date, r: [] };
    return t.five.r;
  }
  /** 오늘의 친구 잡기 기록. 이름 없이 잡은 수만, 많은 차례로 둔다. */
  function catchesOf(date) {
    if (!t.catch || t.catch.date !== date || !t.catch.r) t.catch = { date, r: [] };
    return t.catch.r;
  }
  const gapOf = (cs) => Math.abs(cs - 500);
  const MEDALS = ['🥇', '🥈', '🥉'];
  const sec = (cs) => (cs / 100).toFixed(2);

  /** 칠판 제목 아래 표시. 밸런스 게임과 5초 도전 날에는 지금까지의 결과를 보인다. 다 껐으면 null */
  function tag(date, settings) {
    const plan = dayPlan(date, settings);
    if (!plan) return null;
    const theme = only || plan.theme;
    if (theme === 'balance') {
      const n = votesOf(date);
      if (n[0] + n[1] >= VOTES_MIN) {
        const { opts } = questionOf(date);
        const p = percent(n);
        return `⚖️ ${opts[0]} ${p[0]}% : ${opts[1]} ${p[1]}%`;
      }
    }
    if (theme === 'five') {
      const top = fivesOf(date).slice(0, 3);
      if (top.length) return `⏱️ 5초 도전 ${top.map((cs, i) => `${MEDALS[i]} ${sec(cs)}`).join('  ')}`;
    }
    if (theme === 'catch') {
      const top = catchesOf(date).slice(0, 3);
      if (top.length) return `👆 친구 잡기 ${top.map((c, i) => `${MEDALS[i]} ${c}명`).join('  ')}`;
    }
    return TAGS[theme] || dayTag(date, settings);
  }

  /**
   * 밥알이가 오늘 자란 정도. 날마다 작은 밥알로 시작해, 오늘 기록 하나가 밥 한 숟갈이 된다.
   * 명단의 70%쯤이 먹으면 선물 8개를 다 받도록 선물 하나에 드는 숟갈을 정한다.
   */
  function growth({ settings, today, staffCount }) {
    if (!funConfig(settings).game || !staffCount) return null;
    const max = GIFTS.length;
    const step = Math.max(1, Math.round((staffCount * 0.7) / max));
    const level = Math.min(max, Math.floor(today / step));
    const into = today - level * step;
    return { count: today, level, max, left: step - into, part: level >= max ? 1 : into / step, size: Math.min(1, today / (step * max)) };
  }

  /** 이번 달 놀이 점수(가위바위보) */
  function monthPlay(id) {
    const p = play(id);
    if (p.ym !== t.month) { p.ym = t.month; p.rw = 0; p.cw = 0; }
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
      if (line) return { artNode: iconSpan(st.n >= 100 ? 'trophy' : 'medal'), main: st.n === 1 ? '첫 급식 기록!' : `${st.n}번째 급식 달성!`, sub: line };
      if (W.MILESTONE_STREAK[st.streak]) return { artNode: iconSpan('medal'), main: `${st.streak}일 연속 급식!`, sub: W.MILESTONE_STREAK[st.streak] };
    }
    if (st.order === 1) return { artNode: iconSpan('medal'), main: '오늘 첫 손님!', sub: pick(W.FIRST_GUEST) };
    if (W.ORDER_LUCKY.includes(st.order)) return { artNode: iconSpan('trophy'), main: `오늘 ${st.order}번째 손님!`, sub: '딱 맞춰 오셨어요. 오늘의 행운 번호입니다.' };
    if (t.synced) {
      if (st.school >= 1000 && (st.school % 1000 === 0 || [1004, 1234, 2026, 7777].includes(st.school)) || st.school === 777) {
        return { artNode: iconSpan('trophy'), main: `우리 학교 ${st.school}번째 급식!`, sub: '이 앱에 쌓인 식판 가운데 기념할 번호입니다. 축하합니다!' };
      }
      if (st.monSchool >= 500 && st.monSchool % 500 === 0) {
        return { artNode: iconSpan('trophy'), main: `이번 달 우리 학교 ${st.monSchool}번째 식판!`, sub: '이번 달 급식실의 기념 손님입니다.' };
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
      if (guest) return { artNode: iconSpan('cookie'), main: pick(W.GUEST), sub: luckyLine() };
      for (const c of contexts(date, settings)) {
        if (Math.random() < CTX_CHANCE[c.type]) return { artNode: iconSpan('cookie'), main: nextOf(id, c.key, c.lines), sub: luckyLine() };
      }
      return { artNode: iconSpan('cookie'), main: nextOf(id, 'g', W.FORTUNES), sub: luckyLine() };
    },

    // 밸런스 게임: 둘 중 하나를 누르면 오늘 고른 사람들의 비율이 나온다. 하루 한 표.
    balance(s, { id, date, hold }) {
      const q = questionOf(date);
      const n = votesOf(date);
      const p = id ? play(id) : {};
      const mainEl = h('p.fun-main', q.title);
      const subEl = h('p.fun-sub', '둘 중 하나만! 누르면 다른 분들의 선택이 보입니다.');
      const act = h('div.fun-act.fun-vs');
      // 결과는 방금 누른 버튼 자리에 그대로 채워 보인다. pc가 null이면 아직 비율을 숨긴다.
      const tiles = (me, pc) => act.replaceChildren(...[0, 1].map((i) => h('div.fun-vote', { class: i === me ? 'me' : '' },
        pc ? h('span.fun-vote-fill', { style: { width: `${pc[i]}%` } }) : null,
        h('span.fun-vote-name', `${i === me ? '✓ ' : ''}${q.opts[i]}`), pc ? h('strong', `${pc[i]}%`) : null)));
      const show = (me, again) => {
        const sum = n[0] + n[1];
        const open = sum >= VOTES_MIN;
        if (open) {
          const pc = percent(n);
          mainEl.textContent = pc[me] === 50 ? '정확히 반반! 팽팽합니다.' : pick(pc[me] > 50 ? W.BALANCE_SAY.many : W.BALANCE_SAY.few);
          tiles(me, pc);
        } else {
          mainEl.textContent = `'${q.opts[me]}' 선택!`;
          tiles(me, null);
        }
        subEl.textContent = `${again ? '오늘은 이미 고르셨어요. ' : ''}${open ? `${q.title} · 지금까지 ${sum}명` : `${VOTES_MIN - sum}명이 더 고르면 칠판에 결과가 나옵니다.`}`;
      };
      if (p.vote && p.vote.date === date) {
        queueMicrotask(() => show(p.vote.c, true)); // 카드 틀에 붙은 뒤에 바꿔 그린다
        return { artNode: iconSpan('balance'), mainEl, subEl, actions: act, ms: RESULT_MS };
      }
      const btn = (i) => h('button.fun-pick', {
        type: 'button',
        onclick: (e) => {
          e.stopPropagation();
          n[i] += 1;
          p.vote = { date, c: i };
          save();
          show(i, false);
          hold(RESULT_MS);
          changed();
        },
      }, q.opts[i]);
      act.append(btn(0), h('span.fun-vs-mark', 'VS'), btn(1));
      return { artNode: iconSpan('balance'), mainEl, subEl, actions: act, ms: GAME_MS };
    },

    // 5초 도전: 2초부터 숫자를 가리고, 5.00초에 가깝게 멈춘 차례로 등수를 매긴다. 하루 한 번.
    five(s, { id, date, hold }) {
      const p = id ? play(id) : {};
      const mainEl = h('p.fun-main', '정확히 5초에 멈춰 보세요!');
      const subEl = h('p.fun-sub', '시작을 누르고 5초쯤에 멈춤! 숫자는 2초부터 가려집니다.');
      const act = h('div.fun-act.fun-timer');
      const clock = h('span.fun-clock', '0.00');
      const btn = h('button.fun-go', { type: 'button' }, '시작');
      act.append(clock, btn);
      // 오늘 1·2·3위 기록. 방금 낸 기록이 들어 있으면 테두리를 두른다.
      const topEl = h('p.fun-top');
      const showTop = (mine) => {
        const top = fivesOf(date).slice(0, 3);
        const at = mine == null ? -1 : top.indexOf(mine);
        topEl.replaceChildren(...top.map((cs, i) => h('span', { class: i === at ? 'me' : '' }, `${MEDALS[i]} ${i + 1}위 ${sec(cs)}초`)));
        topEl.hidden = !top.length;
        if (!topEl.isConnected) subEl.after(topEl);
      };
      const result = (cs, again) => {
        const d = fivesOf(date);
        const gap = gapOf(cs);
        const rank = d.filter((x) => gapOf(x) < gap).length + 1;
        clock.textContent = sec(cs);
        clock.classList.remove('hide');
        clock.classList.add('end');
        btn.replaceWith(h('span.fun-gap', h('strong', gap ? `${sec(gap)}초` : '딱 5초!'), gap ? (cs < 500 ? '빨랐어요' : '늦었어요') : '오차 없음'));
        const say = gap === 0 ? W.FIVE.perfect : gap <= 10 ? W.FIVE.great : gap <= 40 ? W.FIVE.good : cs < 500 ? W.FIVE.early : W.FIVE.late;
        mainEl.textContent = d.length > 1 ? `오늘 ${rank}등! ${pick(say)}` : pick(say);
        const bits = [`오늘 ${d.length}명 도전`];
        if (id && p.fiveBest != null) bits.push(`내 최고 기록 ${sec(p.fiveBest)}초 차이`);
        subEl.textContent = (again ? '오늘은 이미 도전하셨어요. ' : '') + bits.join(' · ');
        showTop(cs);
        const card = mainEl.closest('.fun-card');
        if (card && !again && gap <= 10) card.classList.add('fun-big');
      };
      if (p.five && p.five.date === date) {
        queueMicrotask(() => result(p.five.cs, true));
        return { artNode: iconSpan('five'), mainEl, subEl, actions: act, ms: RESULT_MS };
      }
      queueMicrotask(() => showTop());
      let t0 = 0;
      let over = false;
      const finish = (ms) => {
        over = true;
        const cs = Math.round(ms / 10);
        const gap = gapOf(cs);
        const d = fivesOf(date);
        d.push(cs);
        d.sort((x, y) => gapOf(x) - gapOf(y));
        p.five = { date, cs };
        if (id) p.fiveBest = p.fiveBest == null ? gap : Math.min(p.fiveBest, gap);
        save();
        result(cs, false);
        hold(RESULT_MS);
        changed();
      };
      const frame = () => {
        if (over || !btn.isConnected) return; // 다음 사람이 이름을 눌러 카드가 바뀌면 그만둔다
        const ms = performance.now() - t0;
        if (ms >= FIVE_MAX) {
          over = true;
          btn.remove();
          clock.textContent = '땡!';
          clock.classList.remove('hide');
          mainEl.textContent = '10초가 지났어요. 딴생각하셨죠?';
          subEl.textContent = '기록에는 넣지 않았습니다.';
          hold(AFTER_PLAY_MS);
          return;
        }
        if (ms < FIVE_HIDE) clock.textContent = (ms / 1000).toFixed(2);
        else if (!clock.classList.contains('hide')) { clock.textContent = '?.??'; clock.classList.add('hide'); }
        requestAnimationFrame(frame);
      };
      const press = () => {
        if (over) return;
        if (!t0) {
          t0 = performance.now();
          btn.textContent = '멈춤';
          btn.classList.add('run');
          mainEl.textContent = '속으로 세어 보세요…';
          subEl.textContent = '5초가 됐다 싶을 때 멈춤!';
          hold(FIVE_MAX + 3000);
          requestAnimationFrame(frame);
          return;
        }
        const ms = performance.now() - t0;
        if (ms > 600) finish(ms); // 시작하면서 두 번 닿은 것은 멈춤으로 치지 않는다
      };
      // 손을 뗄 때가 아니라 닿는 순간을 잰다. 키보드로 누르면 pointerdown이 없어 click(detail 0)을 받는다.
      btn.addEventListener('pointerdown', (e) => { e.preventDefault(); press(); });
      btn.addEventListener('click', (e) => { e.stopPropagation(); if (e.detail === 0) press(); });
      act.addEventListener('click', (e) => e.stopPropagation());
      return { artNode: iconSpan('five'), mainEl, subEl, actions: act, ms: GAME_MS };
    },

    // 밥알이 키우기: 오늘 급식 기록이 숟갈이 되어 모두 함께 키운다
    grow(s, { grown, gift }) {
      if (!grown) return { artNode: svgSpan('.fun-rice', riceSvg(0)), main: pick(W.GROW_SAY), sub: '밥알이에게 한 숟갈 주셨습니다.' };
      const art = svgSpan('.fun-rice', riceSvg(grown.level));
      art.style.setProperty('--grow', growScale(grown));
      return {
        artNode: art,
        main: gift ? `밥알이가 ${gift.n}${gift.o} 받았어요!` : pick(W.GROW_SAY),
        sub: grown.level >= grown.max ? `오늘 ${grown.count}숟갈 먹고 다 자랐어요. 함께 키워 주셔서 고맙습니다!`
          : `오늘 함께 먹인 밥 ${grown.count}숟갈 · ${grown.left}숟갈 더 먹으면 ${GIFTS[grown.level].n}${GIFTS[grown.level].o} 받아요`,
        big: !!gift,
        // 선물 8개를 칸으로: 받은 선물은 다 차고, 지금 모으는 선물은 먹은 만큼 찬다
        actions: h('div.fun-act.fun-gifts', GIFTS.map((x, i) => h('div.fun-gift', { class: i < grown.level ? 'got' : '' },
          h('div.rice-bar', h('span.rice-bar-fill', { style: { width: `${i < grown.level ? 100 : i === grown.level ? Math.round(grown.part * 100) : 0}%` } })),
          h('span', x.n.replace('나비넥', '나비\u200b넥'))))), // 좁은 칸에서는 '나비' 뒤에서 줄을 바꾼다
      };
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
          subEl.textContent = `${{ win: '이겼습니다', draw: '비겼습니다', lose: '졌습니다' }[res]}${score}`;
          act.className = 'fun-act fun-duel';
          act.replaceChildren(...[[guest ? '손님' : '선생님', hand, res === 'win'], ['밥알이', W.RPS_HANDS[bob], res === 'lose']].map(([w, x, won]) => h('div.fun-throw', { class: won ? 'won' : '' },
            h('span.fun-hand-e', x.e), h('span', `${w} ${x.n}`))));
          hold(AFTER_PLAY_MS);
        },
      }, h('span.fun-hand-e', hand.e), hand.n));
      act.append(...hands);
      return { artNode: svgSpan('.fun-rice', riceSvg(0)), mainEl, subEl, actions: act, ms: GAME_MS };
    },

    // 친구 찾기: 밥그릇 셋 가운데 하나에 친구가 숨고, 그릇이 자리를 바꾼 뒤 하나를 고른다
    cups(s, { id, hold }) {
      const who = rand(FRIENDS.length);
      const f = FRIENDS[who];
      const mainEl = h('p.fun-main', `${f.n}가 숨었어요!`);
      const subEl = h('p.fun-sub', '어느 그릇으로 들어가는지 잘 보세요.');
      const at = rand(3); // 친구가 든 그릇 번호
      const pos = [0, 1, 2]; // 그릇 번호 → 지금 자리
      let ready = false;
      const cups = pos.map((p, i) => h('button.fun-cup', {
        type: 'button', 'aria-label': `그릇 ${i + 1}`, style: { left: `${p * 33.33}%` },
        onclick: () => choose(i),
      }, i === at ? palSpan(who) : null, svgSpan('.fun-lid', BOWL)));
      const act = h('div.fun-act.fun-cups-row', { onclick: (e) => e.stopPropagation() }, cups);
      // 다음 사람이 이름을 눌러 카드가 바뀌면 그만둔다
      const later = (ms, fn) => setTimeout(() => { if (act.isConnected) fn(); }, ms);
      const swap = (left) => {
        if (!left) {
          ready = true;
          act.classList.add('ready');
          mainEl.textContent = `${f.n}는 어디 있을까요?`;
          subEl.textContent = '그릇 하나를 누르세요.';
          return;
        }
        const a = rand(3);
        const b = (a + 1 + rand(2)) % 3;
        [pos[a], pos[b]] = [pos[b], pos[a]];
        [a, b].forEach((i) => { cups[i].style.left = `${pos[i] * 33.33}%`; });
        later(CUP_MS, () => swap(left - 1));
      };
      function choose(i) {
        if (!ready) return;
        ready = false;
        act.classList.remove('ready');
        cups[i].classList.add('open');
        hold(AFTER_PLAY_MS);
        if (i === at) {
          let score = '';
          if (id) {
            const p = monthPlay(id);
            p.cw = (p.cw || 0) + 1;
            save();
            score = ` 이번 달 ${p.cw}번째 성공입니다.`;
          }
          cups[i].classList.add('found');
          mainEl.textContent = pick(W.CUPS.win);
          subEl.textContent = `${f.n}: "${f.say}"${score}`;
        } else {
          mainEl.textContent = pick(W.CUPS.lose);
          subEl.textContent = `${f.n}는 여기 있었어요.`;
          later(450, () => cups[at].classList.add('open'));
        }
      }
      queueMicrotask(() => {
        cups[at].classList.add('open');
        later(1100, () => { cups[at].classList.remove('open'); later(380, () => swap(CUP_SWAPS)); });
      });
      return { artNode: palSpan(who), mainEl, subEl, actions: act, ms: GAME_MS + 1500 + CUP_SWAPS * CUP_MS };
    },

    // 친구 잡기: 6초 동안 그릇에서 고개를 내미는 친구를 누른다
    catch(s, { date, hold }) {
      const mainEl = h('p.fun-main', '고개 내민 친구를 누르세요!');
      const top = catchesOf(date)[0];
      const subEl = h('p.fun-sub', `6초 동안 몇 명이나 잡을까요?${top ? ` 오늘 최고 기록은 ${top}명입니다.` : ''}`);
      const btn = h('button.fun-go', { type: 'button' }, '시작');
      const act = h('div.fun-act', { onclick: (e) => e.stopPropagation() }, btn);
      let score = 0;
      let endAt = 0;
      const spots = Array.from({ length: 5 }, () => {
        const pal = h('span.fun-pop');
        const spot = { pal, up: false, seq: 0 };
        spot.el = h('button.fun-spot', { type: 'button', tabindex: -1, 'aria-label': '그릇' }, pal, svgSpan('.fun-pot', POT));
        spot.el.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          if (!spot.up || performance.now() > endAt) return;
          spot.up = false;
          spot.el.classList.remove('up');
          spot.el.classList.add('hit');
          score += 1;
          mainEl.textContent = `${score}명 잡았어요!`;
        });
        return spot;
      });
      const later = (ms, fn) => setTimeout(() => { if (act.isConnected) fn(); }, ms);
      const pop = () => {
        if (performance.now() > endAt - 350) return;
        const free = spots.filter((x) => !x.up);
        if (free.length) {
          const spot = pick(free);
          const my = ++spot.seq;
          spot.pal.innerHTML = friendSvg(rand(FRIENDS.length)); // 고정된 그림
          spot.up = true;
          spot.el.classList.remove('hit');
          spot.el.classList.add('up');
          later(950, () => { if (spot.seq === my) { spot.up = false; spot.el.classList.remove('up'); } });
        }
        later(330 + rand(160), pop);
      };
      const finish = () => {
        const d = catchesOf(date);
        d.push(score);
        d.sort((a, b) => b - a);
        save();
        const rank = d.filter((x) => x > score).length + 1;
        mainEl.textContent = `${score}명 잡았어요! ${pick(score >= 10 ? W.CATCH.great : score >= 5 ? W.CATCH.good : W.CATCH.few)}`;
        subEl.textContent = d.length > 1 ? `오늘 ${rank}등입니다. 최고 기록은 ${d[0]}명, ${d.length}명이 도전했어요.` : '오늘 첫 도전입니다. 이 기록을 누가 넘을까요?';
        spots.forEach((x) => { x.seq += 1; x.up = false; x.el.classList.remove('up'); });
        const card = act.closest('.fun-card');
        if (card && score > 0 && rank === 1) card.classList.add('fun-big');
        hold(RESULT_MS);
        changed();
      };
      btn.addEventListener('click', () => {
        act.classList.add('fun-spots');
        act.replaceChildren(...spots.map((x) => x.el));
        endAt = performance.now() + CATCH_MS;
        mainEl.textContent = '지금이에요!';
        subEl.textContent = '고개 내민 친구를 콕콕!';
        hold(CATCH_MS + 3000);
        pop();
        later(CATCH_MS, finish);
      });
      return { artNode: palSpan(rand(FRIENDS.length)), mainEl, subEl, actions: act, ms: GAME_MS };
    },

    /** 오늘 놀이를 이미 한 사람이 취소하고 다시 기록했을 때 */
    again() {
      return { artNode: palSpan(rand(FRIENDS.length)), main: '다시 기록했어요. 맛있게 드세요!', sub: '오늘 놀이는 이미 나왔어요. 다음 급식 때 또 만나요.' };
    },

    record(s, { st, guest, fr }) {
      if (guest) return { artNode: iconSpan('record'), main: `오늘 ${st.order}번째로 오셨어요.`, sub: pick(W.GUEST) };
      const facts = [`오늘 ${st.order}번째로 오셨어요.`];
      if (st.known) {
        facts.push(`이번 달 ${st.mon}번째 급식이에요.`);
        if (st.n > 1) facts.push(`이 앱으로 기록한 ${st.n}번째 급식이에요.`);
        if (st.streak >= 3) facts.push(`${st.streak}일 연속으로 급식을 드셨어요.`);
        if (st.days >= 3 && st.mon >= st.days) facts.push(`이번 달 급식 ${st.days}일, 하루도 안 빠지셨어요.`);
        else if (st.days >= 3) facts.push(`이번 달 급식일 ${st.days}일 가운데 ${st.mon}일 드셨어요.`);
        facts.push(`이번 달 우리 학교 ${st.monSchool}번째 식판이에요.`);
      }
      if (!fr) return { artNode: iconSpan('record'), main: pick(facts), sub: pick(W.RECORD_TAILS) };
      // 친구 모으기 도장판: 다섯 칸을 채우면 새 친구
      const f = FRIENDS[fr.newest];
      const board = fr.next == null
        ? h('div.fun-act.fun-board', h('span.fun-board-cap', `반찬 친구 ${FRIENDS.length}명을 모두 만났어요!`))
        : h('div.fun-act.fun-board',
          h('div.fun-slots', Array.from({ length: FRIEND_EVERY }, (_, i) => h('span', { class: i < fr.filled ? 'on' : '' }, i < fr.filled ? '밥' : '')), palSpan(fr.next, true)),
          h('span.fun-board-cap', `${fr.left}번 더 드시면 새 친구 (${fr.list.length}/${FRIENDS.length})`));
      return { artNode: palSpan(fr.newest), main: pick(facts), sub: `${f.n}: "${f.say}"`, actions: board };
    },
  };

  /**
   * 기록한 사람에게 보여 줄 카드. 재미 요소를 다 껐으면 null.
   * order: 오늘 몇 번째로 기록했는지(이 사람 포함), hold(ms): 카드가 떠 있는 시간을 다시 정한다
   */
  function card(s, { date, settings, order, staffCount, hold }) {
    const plan = dayPlan(date, settings);
    if (!plan) return null;
    setDay(date); // 아래 횟수는 '오늘 전까지'를 바탕으로 한다
    const guest = !!s.walkIn || isWalkInId(s.id);
    const id = guest ? null : s.id;
    const st = stats(s.id, order, guest);
    const ctx = contexts(date, settings).find((c) => c.label);
    const who = `${s.name} ${honorOf(s.type)}`;

    let kind;
    let spec = plan.cfg.record && !only ? milestone(st) : null;
    const fr = plan.cfg.record && st.known ? friendsOf(id, st.n) : null;
    if (fr && fr.fresh && !only) {
      const f = FRIENDS[fr.newest];
      if (spec) spec.sub += ` 새 친구 ${f.n}도 만났어요!`;
      else spec = { artNode: palSpan(fr.newest), main: `새 친구 ${f.n}를 만났어요!`, sub: `${f.w} ${f.n}: "${f.say}" 지금까지 만난 친구 ${fr.list.length}/${FRIENDS.length}`, label: '새 반찬 친구' };
    }
    // 이 한 숟갈로 밥알이가 선물을 받게 되면 어떤 카드에서든 윗줄에 알린다
    const grown = growth({ settings, today: order, staffCount });
    const before = growth({ settings, today: order - 1, staffCount });
    const gift = grown && grown.level > before.level ? GIFTS[grown.level - 1] : null;
    if (spec) {
      kind = 'milestone';
      spec.big = true;
      spec.label = spec.label || '축하합니다';
    } else {
      kind = plan.theme === 'mix' ? pick(plan.kinds) : plan.theme;
      if (plan.kinds.length > 1 && Math.random() < SURPRISE) kind = pick(plan.kinds.filter((k) => k !== kind));
      if (only) kind = only;
      const p = id && ONCE.has(kind) ? play(id) : null;
      const label = KINDS[kind].label;
      if (p && p.got === date) kind = 'again';
      else if (p) { p.got = date; save(); }
      spec = makers[kind](s, { id, guest, date, settings, plan, st, fr, grown, gift, hold });
      spec.label = label.replace(/^\S+ /, ''); // 앞의 그림은 카드에 크게 있으므로 뺀다
    }

    const artEl = spec.artNode || h('span.fun-emoji', spec.art);
    const mainEl = spec.mainEl || h('p.fun-main', spec.main);
    if ([...mainEl.textContent].length > 24) mainEl.classList.add('long');
    const subEl = spec.subEl || (spec.sub ? h('p.fun-sub', spec.sub) : null);
    const el = h('div.fun-card', { class: `fun-${kind}${spec.big ? ' fun-big' : ''}` },
      h('div.fun-head', h('div.fun-art', artEl), h('div.fun-text',
        h('p.fun-kicker', [who, gift && kind !== 'grow' ? `🍚 밥알이가 ${gift.n}${gift.o} 받았어요!` : null, spec.label, ctx && ctx.label].filter(Boolean).join(' · ')),
        mainEl, subEl)),
      spec.actions || null,
      h('button.fun-close', { type: 'button', 'aria-label': '닫기' }, '×'),
      spec.big ? dust() : null);
    return { el, ms: spec.ms || (spec.big ? BIG_MS : SHOW_MS) };
  }

  /** 축하 카드에 흩날리는 분필 가루 */
  function dust() {
    return h('div.fun-dust', { 'aria-hidden': 'true' }, Array.from({ length: 14 }, (_, i) => h('span', {
      style: { left: `${4 + i * 7 + rand(5)}%`, animationDelay: `${(rand(90) / 100).toFixed(2)}s`, color: W.DUST_COLORS[i % 4] },
    }, i % 3 ? '✦' : '★')));
  }

  return { card, tag, growth, rollDay, sync, setDay };
}
