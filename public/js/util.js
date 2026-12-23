// 공통 도우미: 날짜(서울 기준), 초성, DOM, 알림, 확인 창

const TZ = 'Asia/Seoul';
const dateFmt = new Intl.DateTimeFormat('sv-SE', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const timeFmt = new Intl.DateTimeFormat('ko-KR', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false });

// ── 구분(체크 화면의 탭) ──
// 관리자가 설정에서 이름, 순서, 색, 단가를 바꾼다(settings.types).
// 아래 TYPES, TYPE_KEYS, TYPE_INFO는 설정이 바뀔 때 applyTypes가 그 자리에서 고쳐 쓴다.
export const TYPE_COLORS = [
  { key: 'navy', label: '남색', c: '#2F5FA8', t: '#E5EEFC' },
  { key: 'umber', label: '갈색', c: '#A8651A', t: '#FCF0DE' },
  { key: 'green', label: '녹색', c: '#2B8059', t: '#E1F4E9' },
  { key: 'plum', label: '자주', c: '#95509A', t: '#F8E9F8' },
  { key: 'teal', label: '청록', c: '#1C7684', t: '#DEF2F4' },
  { key: 'slate', label: '회색', c: '#56616F', t: '#EDF0F4' },
];
export const DEFAULT_TYPES = [
  { id: 'teacher', label: '교사', color: 'navy' },
  { id: 'employee', label: '직원', color: 'umber' },
  { id: 'lecturer', label: '강사', color: 'green' },
  { id: 'guest', label: '외부인', color: 'plum', walkIn: true },
];
const TYPE_ID = /^[A-Za-z0-9_-]{1,24}$/;

export const TYPES = {}; // id → 이름(지운 구분 포함: 지난 기록 표시용)
export const TYPE_KEYS = []; // 지금 쓰는 구분 id, 탭 순서대로
export const TYPE_INFO = {}; // id → { id, label, color, price, walkIn, removed }

/** 설정의 구분 목록을 고르게 만든다. 예전 설정(priceTeacher 등)도 받는다. */
export function normalizeTypes(settings = {}) {
  let list = Array.isArray(settings.types) ? settings.types.filter((t) => t && TYPE_ID.test(String(t.id))) : [];
  if (!list.length) {
    const legacy = { teacher: settings.priceTeacher, employee: settings.priceEmployee, lecturer: settings.priceLecturer };
    list = DEFAULT_TYPES.map((t) => ({ ...t, price: t.id === 'teacher' ? Number(legacy.teacher) || 0 : legacy[t.id] }));
  }
  const out = list.map((t) => ({
    id: String(t.id),
    label: String(t.label || t.id).slice(0, 12),
    color: TYPE_COLORS.some((c) => c.key === t.color) ? t.color : 'slate',
    price: t.price === '' || t.price == null ? null : Number(t.price) || 0,
    walkIn: !!t.walkIn,
    removed: !!t.removed,
  }));
  if (!out.some((t) => !t.removed)) out.unshift({ ...DEFAULT_TYPES[0], price: 0, walkIn: false, removed: false });
  return out;
}

export function colorOf(key) {
  return TYPE_COLORS.find((c) => c.key === key) || TYPE_COLORS[TYPE_COLORS.length - 1];
}

let typeStyle = null;
/** 설정이 바뀔 때 부른다: 구분 목록과 탭 색을 새로 맞춘다 */
export function applyTypes(settings) {
  const list = normalizeTypes(settings || {});
  for (const k of Object.keys(TYPES)) delete TYPES[k];
  for (const k of Object.keys(TYPE_INFO)) delete TYPE_INFO[k];
  TYPE_KEYS.length = 0;
  for (const t of list) {
    TYPES[t.id] = t.label;
    TYPE_INFO[t.id] = t;
    if (!t.removed) TYPE_KEYS.push(t.id);
  }
  if (typeof document === 'undefined') return;
  if (!typeStyle) { typeStyle = document.createElement('style'); document.head.append(typeStyle); }
  typeStyle.textContent = list.map((t) => {
    const c = colorOf(t.color);
    return `[data-type="${t.id}"] { --tc: ${c.c}; --tt: ${c.t}; }\n.kiosk[data-tab="${t.id}"] { --c: ${c.c}; --t: ${c.t}; }`;
  }).join('\n');
}
applyTypes({});

/** 명단 없이 이름을 적어 기록한 사람(외부인 등)의 ID */
export const isWalkInId = (id) => String(id).startsWith('w-');
export const newWalkInId = () => 'w-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
/** '선생님' 또는 '님' */
export const honorOf = (type) => (TYPE_INFO[type] && TYPE_INFO[type].walkIn ? '님' : '선생님');

/** 구분별 인원 문구: '교사 3명, 강사 2명'. 0명인 구분은 뺀다. */
export function typeCountText(list) {
  const keys = [...TYPE_KEYS, ...new Set(list.map((x) => x.type).filter((t) => !TYPE_KEYS.includes(t)))];
  return keys.map((t) => [t, list.filter((x) => x.type === t).length])
    .filter(([, n]) => n).map(([t, n]) => `${TYPES[t] || t} ${n}명`).join(', ');
}
export const CANCEL_MINUTES = 10;
export const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

/** 서울 시간 기준 'YYYY-MM-DD' */
export function todayStr(d = new Date()) {
  return dateFmt.format(d);
}

/** Date → 'HH:MM' (서울) */
export function timeStr(d) {
  if (!d) return '';
  return timeFmt.format(d);
}

/** 'YYYY-MM-DD' → { y, m, d, dow } */
export function parseDate(s) {
  const [y, m, d] = s.split('-').map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return { y, m, d, dow };
}

export function dateLabel(s, withYear = false) {
  const { y, m, d, dow } = parseDate(s);
  return `${withYear ? y + '년 ' : ''}${m}월 ${d}일 (${WEEKDAYS[dow]})`;
}

export function monthStr(d = new Date()) {
  return todayStr(d).slice(0, 7);
}

/** 'YYYY-MM' → 그 달의 모든 날짜 문자열 */
export function daysOfMonth(ym) {
  const [y, m] = ym.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const out = [];
  for (let d = 1; d <= last; d++) out.push(`${ym}-${String(d).padStart(2, '0')}`);
  return out;
}

export function isWeekend(s) {
  const { dow } = parseDate(s);
  return dow === 0 || dow === 6;
}

export function shiftMonth(ym, delta) {
  const [y, m] = ym.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function shiftDate(s, delta) {
  const { y, m, d } = parseDate(s);
  const t = new Date(Date.UTC(y, m - 1, d + delta));
  return t.toISOString().slice(0, 10);
}

// ── 집계 기간 ─────────────────────────────────────────
/** 식대 기간의 마감일. 기본 기간은 지난달 마감 다음 날(21일)부터 이번 달 마감일(20일)까지다. */
export const PERIOD_DAY = 20;
/** 한 번에 고를 수 있는 가장 긴 기간(일). 연도를 잘못 넣어 1년 치를 읽는 일을 막는다. */
export const PERIOD_MAX_DAYS = 93;

/** 기본 집계 기간: 지난달 21일 ~ 이번 달 20일. 이어지는 기간끼리 겹치는 날이 없다. */
export function defaultPeriod(today = todayStr()) {
  const ym = today.slice(0, 7);
  const dd = String(PERIOD_DAY).padStart(2, '0');
  return { from: shiftDate(`${shiftMonth(ym, -1)}-${dd}`, 1), to: `${ym}-${dd}` };
}

/** 날짜를 달 단위로 옮긴다. 그 달에 없는 날(31일 등)은 말일로 맞춘다. */
export function shiftMonthDate(s, delta) {
  const { d } = parseDate(s);
  const ym = shiftMonth(s.slice(0, 7), delta);
  const [y, m] = ym.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${ym}-${String(Math.min(d, last)).padStart(2, '0')}`;
}

/** from부터 to까지(둘 다 포함) 날짜 문자열 */
export function daysBetween(from, to) {
  const out = [];
  for (let d = from; d <= to && out.length <= 400; d = shiftDate(d, 1)) out.push(d);
  return out;
}

/** 'YYYY-MM-DD' 형식이고 달력에 있는 날짜인가 */
export function isDateStr(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) return false;
  const { y, m, d } = parseDate(s);
  const t = new Date(Date.UTC(y, m - 1, d));
  return y >= 2000 && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

/** '2026년 11월 20일 ~ 12월 20일'. 해가 바뀌면 끝나는 날에도 연도를 적는다. */
export function periodLabel(from, to) {
  const a = parseDate(from);
  const b = parseDate(to);
  return `${a.y}년 ${a.m}월 ${a.d}일 ~ ${b.y !== a.y ? b.y + '년 ' : ''}${b.m}월 ${b.d}일`;
}

// ── 초성 ─────────────────────────────────────────────
const CHO = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
const BASE = { 'ㄲ': 'ㄱ', 'ㄸ': 'ㄷ', 'ㅃ': 'ㅂ', 'ㅆ': 'ㅅ', 'ㅉ': 'ㅈ' };
export const CHO_FILTERS = ['ㄱ', 'ㄴ', 'ㄷ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅅ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];

export function initialOf(name) {
  const c = (name || '').trim().charCodeAt(0);
  if (c >= 0xac00 && c <= 0xd7a3) {
    const cho = CHO[Math.floor((c - 0xac00) / 588)];
    return BASE[cho] || cho;
  }
  return '기타';
}

export const byName = (a, b) => a.name.localeCompare(b.name, 'ko') || (a.memo || '').localeCompare(b.memo || '', 'ko');

// ── DOM ──────────────────────────────────────────────
/** h('div.cls#id', {attrs}, ...children) */
export function h(tag, attrs, ...children) {
  const [, name = 'div', rest = ''] = tag.match(/^([a-z0-9-]*)(.*)$/i);
  const el = document.createElement(name || 'div');
  rest.replace(/([.#])([^.#]+)/g, (_, sym, val) => {
    if (sym === '.') el.classList.add(val); else el.id = val;
  });
  if (attrs && (typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs))) {
    children.unshift(attrs);
    attrs = null;
  }
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'class') el.className += ' ' + v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children) {
    if (c == null || c === false) continue;
    if (Array.isArray(c)) append(el, c);
    else el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

/** el 안을 children으로 바꾼다. null, false는 건너뛴다 */
export function put(el, ...children) {
  el.replaceChildren();
  append(el, children);
  return el;
}

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function won(n) {
  return (Number(n) || 0).toLocaleString('ko-KR') + '원';
}

// ── 알림 ─────────────────────────────────────────────
export function toast(msg, kind = 'info', ms = 2600) {
  const root = document.getElementById('toast-root');
  const t = h('div.toast', { class: kind, role: 'status' }, msg);
  root.append(t);
  setTimeout(() => t.classList.add('out'), ms);
  setTimeout(() => t.remove(), ms + 400);
}

/** 확인 창. 확인 시 true */
export function confirmBox({ title, body = '', ok = '확인', cancel = '취소', danger = false }) {
  return new Promise((resolve) => {
    const close = (v) => { wrap.remove(); document.removeEventListener('keydown', onKey); resolve(v); };
    const onKey = (e) => { if (e.key === 'Escape') close(false); };
    const okBtn = h('button.btn', { class: danger ? 'danger' : 'primary', onclick: () => close(true) }, ok);
    const wrap = h('div.modal-wrap', { onclick: (e) => { if (e.target === wrap) close(false); } },
      h('div.modal.small', { role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
        h('h2', title),
        body ? h('p.modal-body', body) : null,
        h('div.modal-actions',
          h('button.btn.ghost', { onclick: () => close(false) }, cancel),
          okBtn)));
    document.getElementById('modal-root').append(wrap);
    document.addEventListener('keydown', onKey);
    okBtn.focus();
  });
}

/**
 * 내용을 직접 넣는 창. close() 함수를 돌려준다.
 * idleMs를 주면 그동안 아무도 손대지 않을 때 저절로 닫는다(급식실에서 창을 열어 둔 채 떠난 경우).
 */
export function openModal(content, { wide = false, onClose, idleMs = 0 } = {}) {
  let closed = false;
  let idle = 0;
  const close = () => {
    if (closed) return;
    closed = true;
    clearTimeout(idle);
    wrap.remove();
    document.removeEventListener('keydown', onKey);
    if (onClose) onClose();
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const touch = () => { if (idleMs && !closed) { clearTimeout(idle); idle = setTimeout(close, idleMs); } };
  const wrap = h('div.modal-wrap', { onclick: (e) => { if (e.target === wrap) close(); } },
    h('div.modal', { class: wide ? 'wide' : '', role: 'dialog', 'aria-modal': 'true' }, content));
  document.getElementById('modal-root').append(wrap);
  document.addEventListener('keydown', onKey);
  ['pointerdown', 'pointermove', 'input'].forEach((t) => wrap.addEventListener(t, touch));
  touch();
  return close;
}

export function friendlyError(e) {
  const code = e && (e.code || e.message || '');
  if (/already|exists/.test(code)) return '이미 기록되어 있습니다.';
  if (/permission/.test(code)) return '권한이 없습니다. 관리자에게 계정 등록을 요청하세요.';
  if (/invalid-credential|wrong-password|user-not-found|invalid-email/.test(code)) return '아이디 또는 비밀번호가 맞지 않습니다.';
  if (/email-already-in-use/.test(code)) return '이미 쓰고 있는 아이디입니다.';
  if (/weak-password/.test(code)) return '비밀번호는 6자 이상이어야 합니다.';
  if (/too-many-requests/.test(code)) return '시도가 너무 많습니다. 잠시 후 다시 해 주세요.';
  if (/network|unavailable|offline/.test(code)) return '인터넷 연결을 확인해 주세요.';
  return '처리하지 못했습니다. (' + code + ')';
}

/** 아이디 → 로그인용 이메일. '@'가 없으면 태블릿용 가상 주소를 붙인다 */
export const KIOSK_DOMAIN = 'kiosk.example.com';
export function toEmail(id) {
  const v = String(id || '').trim().toLowerCase();
  return v.includes('@') ? v : `${v}@${KIOSK_DOMAIN}`;
}
export function displayId(email) {
  return String(email || '').replace('@' + KIOSK_DOMAIN, '');
}
