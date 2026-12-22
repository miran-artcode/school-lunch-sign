// 공통 도우미: 날짜(서울 기준), 초성, DOM, 알림, 확인 창

const TZ = 'Asia/Seoul';
const dateFmt = new Intl.DateTimeFormat('sv-SE', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const timeFmt = new Intl.DateTimeFormat('ko-KR', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false });

export const TYPES = { teacher: '교사', employee: '직원', lecturer: '강사' };
export const TYPE_KEYS = ['teacher', 'employee', 'lecturer'];

/** 구분별 인원 문구: '교사 3명, 강사 2명'. 0명인 구분은 뺀다. */
export function typeCountText(list) {
  return TYPE_KEYS.map((t) => [t, list.filter((x) => x.type === t).length])
    .filter(([, n]) => n).map(([t, n]) => `${TYPES[t]} ${n}명`).join(', ');
}
export const CANCEL_MINUTES = 5;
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

/** 내용을 직접 넣는 창. close() 함수를 돌려준다 */
export function openModal(content, { wide = false, onClose } = {}) {
  const close = () => { wrap.remove(); document.removeEventListener('keydown', onKey); onClose && onClose(); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const wrap = h('div.modal-wrap', { onclick: (e) => { if (e.target === wrap) close(); } },
    h('div.modal', { class: wide ? 'wide' : '', role: 'dialog', 'aria-modal': 'true' }, content));
  document.getElementById('modal-root').append(wrap);
  document.addEventListener('keydown', onKey);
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
