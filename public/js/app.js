// 시작점: 저장소 선택, 로그인 상태에 따라 화면 전환
import { firebaseConfig } from './firebase-config.js';
import { h, toast, friendlyError, displayId, applyTypes } from './util.js';
import { renderKiosk } from './kiosk.js';
import { renderAdmin } from './admin.js';

const params = new URLSearchParams(location.search);
const configured = firebaseConfig && firebaseConfig.apiKey && !firebaseConfig.apiKey.startsWith('YOUR_');
const DEMO = params.has('demo') || !configured;

const root = document.getElementById('app');
let store;
let cleanup = null;
let user = null;

async function boot() {
  if (DEMO) {
    const { createDemoStore } = await import('./store-demo.js');
    store = createDemoStore();
  } else {
    const { createFirebaseStore } = await import('./store-firebase.js');
    store = createFirebaseStore(firebaseConfig);
  }
  // 설정이 들어올 때마다 구분(탭) 목록을 먼저 맞춘 뒤 화면에 넘긴다
  const watchSettings = store.watchSettings.bind(store);
  store.watchSettings = (cb) => watchSettings((s) => { applyTypes(s); cb(s); });
  store.onAuth((u) => { user = u; route(); });
  window.addEventListener('hashchange', route);
}

function mount(fn) {
  if (cleanup) { try { cleanup(); } catch { /* 이미 정리됨 */ } }
  root.replaceChildren();
  if (DEMO) root.append(demoBar());
  const host = h('div.view');
  root.append(host);
  try {
    cleanup = fn(host) || null;
  } catch (e) {
    // 화면을 그리다 오류가 나도 빈 화면으로 멈추지 않게 한다
    console.error(e);
    cleanup = null;
    host.replaceChildren();
    cleanup = brokenView(host);
  }
}

// 관리 화면은 주소 끝이 /admin일 때만, 비밀번호를 한 번 더 넣어야 열린다.
// 그 밖의 주소(/, /kiosk)는 관리자 계정이어도 체크 화면만 연다(급식실 태블릿에서 누가 눌러도 관리 화면으로 못 가게).
const ADMIN_PATH = /^\/admin\/?$/;
const isAdminPage = () => ADMIN_PATH.test(location.pathname);
const go = (hash, path) => {
  // 다른 주소로 옮길 때는 페이지를 새로 연다: 관리 화면 잠금이 다시 걸린다
  if (path && location.pathname !== path) { location.assign(path + location.search + hash); return; }
  if (location.hash === hash) route(); else location.hash = hash;
};

// 잠금 풀림은 메모리에만 둔다(새로 고침하거나 다른 주소로 가면 다시 잠긴다)
const IDLE_LOCK_MS = 15 * 60 * 1000;
let unlocked = false;
let loggingIn = false; // /admin에서 방금 비밀번호로 로그인했으면 또 묻지 않는다
let idleTimer = null;
function lockAdmin() { unlocked = false; clearTimeout(idleTimer); route(); }
function touchAdmin() {
  if (!unlocked) return;
  clearTimeout(idleTimer);
  idleTimer = setTimeout(lockAdmin, IDLE_LOCK_MS);
}
['pointerdown', 'keydown'].forEach((t) => window.addEventListener(t, touchAdmin, { passive: true }));

async function route() {
  if (!user) {
    unlocked = false;
    if (DEMO) return mount(demoLogin);
    let done = true;
    try { done = await store.isSetupDone(); } catch { /* 연결이 없으면 로그인 화면 */ }
    if (user) return undefined; // 기다리는 사이에 로그인했으면 그쪽에서 이미 화면을 열었다
    return mount(done ? loginView : setupView);
  }
  if (loggingIn) { loggingIn = false; if (isAdminPage()) unlocked = true; }
  if (!user.role) return mount(user.error && isNetError(user.error) ? waitNetView : unregisteredView);
  const ctx = { store, user, go, demo: DEMO };
  if (user.role === 'admin' && isAdminPage()) {
    if (!unlocked) return mount(adminLockView);
    touchAdmin();
    return mount((el) => renderAdmin(el, ctx));
  }
  // 체크 전용 계정으로 /admin을 열면 로그아웃만 할 수 있다(체크 화면에는 메뉴가 없다)
  if (isAdminPage()) return mount(kioskAccountView);
  return mount((el) => renderKiosk(el, ctx));
}

// ── 화면들 ───────────────────────────────────────────

function shell(title, lead, ...body) {
  return h('main.auth',
    h('div.auth-card',
      h('div.auth-mark', { 'aria-hidden': 'true' }, h('span', '급식')),
      h('h1', title),
      lead ? h('p.auth-lead', lead) : null,
      ...body));
}

function field(label, input, hint) {
  return h('label.field', h('span.field-label', label), input, hint ? h('span.field-hint', hint) : null);
}

function loginView(el) {
  const id = h('input', { type: 'text', autocomplete: 'username', required: true, autocapitalize: 'off', spellcheck: false });
  const pw = h('input', { type: 'password', autocomplete: 'current-password', required: true });
  const err = h('p.form-error', { role: 'alert' });
  const btn = h('button.btn.primary.block', { type: 'submit' }, '로그인');
  const form = h('form.auth-form', {
    onsubmit: async (e) => {
      e.preventDefault();
      err.textContent = '';
      btn.disabled = true;
      loggingIn = true;
      try { await store.signIn(id.value, pw.value); } catch (ex) { loggingIn = false; err.textContent = friendlyError(ex); btn.disabled = false; }
    },
  },
  field('아이디 또는 이메일', id),
  field('비밀번호', pw),
  err, btn,
  h('button.link', {
    type: 'button',
    onclick: async () => {
      if (!id.value.includes('@')) { err.textContent = '비밀번호 재설정 메일은 이메일로 만든 관리자 계정만 받을 수 있습니다. 태블릿 계정은 관리자가 새로 만들어 주세요.'; return; }
      try { await store.resetPassword(id.value.trim()); toast(`${id.value.trim()}로 재설정 메일을 보냈습니다.`); } catch (ex) { err.textContent = friendlyError(ex); }
    },
  }, '비밀번호를 잊었어요'));
  el.append(shell('교직원 급식 확인', '체크용 태블릿은 관리자가 만들어 준 아이디로 한 번만 로그인해 두면 됩니다.', form));
  id.focus();
}

/** /admin 잠금 화면: 지금 로그인한 관리자 계정의 비밀번호를 서버에 확인한 뒤 관리 화면을 연다 */
function adminLockView(el) {
  const pw = h('input', { type: 'password', autocomplete: 'off', required: true });
  const err = h('p.form-error', { role: 'alert' });
  const btn = h('button.btn.primary.block', { type: 'submit' }, '관리 화면 열기');
  const form = h('form.auth-form', {
    onsubmit: async (e) => {
      e.preventDefault();
      err.textContent = '';
      btn.disabled = true;
      try {
        await store.verifyPassword(pw.value);
        unlocked = true;
        route();
      } catch (ex) {
        err.textContent = friendlyError(ex);
        btn.disabled = false;
        pw.value = '';
        pw.focus();
      }
    },
  },
  field('비밀번호', pw, DEMO ? '체험 모드에서는 아무 글자나 적으면 됩니다.' : null),
  err, btn,
  h('button.btn.block', { type: 'button', onclick: () => go('', '/kiosk') }, '체크 화면으로'));
  el.append(shell('관리 화면', '명단과 설정을 바꾸는 화면입니다. 비밀번호를 넣어 주세요.', form));
  pw.focus();
}

/** 체크 전용 계정의 /admin: 비밀번호를 넣어야 로그아웃된다 */
function kioskAccountView(el) {
  const pw = h('input', { type: 'password', autocomplete: 'off', required: true });
  const err = h('p.form-error', { role: 'alert' });
  const btn = h('button.btn.danger.block', { type: 'submit' }, '로그아웃');
  const form = h('form.auth-form', {
    onsubmit: async (e) => {
      e.preventDefault();
      err.textContent = '';
      btn.disabled = true;
      try {
        await store.verifyPassword(pw.value);
        await store.signOut();
      } catch (ex) {
        err.textContent = friendlyError(ex);
        btn.disabled = false;
        pw.value = '';
        pw.focus();
      }
    },
  },
  field('비밀번호', pw, navigator.onLine ? null : '인터넷이 끊겨 있습니다. 올라가지 않은 기록이 있을 수 있으니 연결된 뒤 로그아웃하세요.'),
  err, btn,
  h('button.btn.block', { type: 'button', onclick: () => go('', '/kiosk') }, '체크 화면으로'));
  el.append(shell('체크 전용 계정', '이 계정은 관리 화면을 쓸 수 없습니다. 로그아웃하려면 이 계정 비밀번호를 넣으세요.', form));
  pw.focus();
}

function setupView(el) {
  const title = h('input', { type: 'text', value: '교직원 급식', required: true });
  const email = h('input', { type: 'email', autocomplete: 'username', required: true });
  const pw = h('input', { type: 'password', autocomplete: 'new-password', minlength: 6, required: true });
  const pw2 = h('input', { type: 'password', autocomplete: 'new-password', minlength: 6, required: true });
  const err = h('p.form-error', { role: 'alert' });
  const btn = h('button.btn.primary.block', { type: 'submit' }, '관리자 계정 만들기');
  const form = h('form.auth-form', {
    onsubmit: async (e) => {
      e.preventDefault();
      err.textContent = '';
      if (pw.value !== pw2.value) { err.textContent = '비밀번호 두 칸이 서로 다릅니다.'; return; }
      btn.disabled = true;
      try {
        await store.setupFirstAdmin(email.value, pw.value, title.value.trim());
        toast('관리자 계정을 만들었습니다. 명단부터 등록하세요.', 'ok', 4000);
      } catch (ex) {
        err.textContent = friendlyError(ex);
        btn.disabled = false;
        store.signOut().catch(() => {});
      }
    },
  },
  field('체크 화면 제목', title, '태블릿 맨 위에 보입니다. 예: ○○고 교직원 급식'),
  field('관리자 이메일', email, '학교 업무용 이메일을 권합니다. 담당자가 바뀌면 관리자를 추가해 넘겨주세요.'),
  field('비밀번호', pw, '6자 이상'),
  field('비밀번호 확인', pw2),
  err, btn);
  el.append(shell('처음 시작하기', '아직 관리자가 없습니다. 지금 만드는 계정이 첫 관리자가 됩니다.', form));
  email.focus();
}

const isNetError = (e) => /network|unavailable|offline|timeout|deadline|fetch/i.test(String((e && (e.code || e.message)) || e));

/** 연결되면 저절로 다시 연다. 와이파이는 잡혔는데 인터넷이 안 되는 경우도 있어 30초마다도 시도한다 */
function retryWhenOnline() {
  const retry = () => { if (navigator.onLine) location.reload(); };
  window.addEventListener('online', retry);
  const t = setInterval(retry, 30000);
  return () => { window.removeEventListener('online', retry); clearInterval(t); };
}

function waitNetView(el) {
  el.append(shell('인터넷 연결을 기다리는 중', '연결되면 저절로 다시 열립니다. 태블릿의 와이파이를 확인해 주세요.',
    h('div.auth-form', h('button.btn.primary.block', { onclick: () => location.reload() }, '다시 시도'))));
  return retryWhenOnline();
}

/** 화면을 그리지 못했을 때. 30초마다 저절로 다시 연다 */
function brokenView(el) {
  el.append(shell('화면을 열지 못했습니다', '30초 뒤 저절로 다시 엽니다. 이미 누른 기록은 그대로 남아 있습니다.',
    h('div.auth-form', h('button.btn.primary.block', { onclick: () => location.reload() }, '지금 다시 열기'))));
  const t = setInterval(() => location.reload(), 30000);
  return () => clearInterval(t);
}

function unregisteredView(el) {
  el.append(shell('등록되지 않은 계정', null,
    h('p.auth-lead', `${displayId(user.email)} 계정은 아직 급식 확인 앱에 등록되지 않았습니다. 관리자에게 등록을 요청하세요.`),
    user.error ? h('p.form-error', friendlyError(user.error)) : null,
    h('button.btn.block', { onclick: () => store.signOut() }, '로그아웃')));
}

function demoLogin(el) {
  el.append(shell('교직원 급식 확인 체험', '데이터는 이 브라우저에만 저장됩니다. 예시 명단이 들어 있습니다.',
    h('div.auth-form',
      h('button.btn.primary.block', { onclick: () => { demoPath('/admin'); unlocked = true; store.signInAs('admin'); } }, '관리자로 시작'),
      h('button.btn.block', { onclick: () => { demoPath('/kiosk'); store.signInAs('kiosk'); } }, '체크 태블릿으로 시작'))));
}

/** 체험 모드는 새로 열지 않고 주소만 바꾼다(?demo는 그대로) */
function demoPath(path) {
  history.replaceState(null, '', path + location.search);
}

function demoBar() {
  return h('div.demo-bar',
    h('span', '체험 모드입니다. 기록은 이 브라우저에만 남습니다.'),
    h('button.link', {
      onclick: () => { store.resetDemo(); toast('예시 데이터로 되돌렸습니다.'); },
    }, '예시 데이터로 되돌리기'));
}

boot().catch((e) => {
  console.warn(e);
  root.replaceChildren(h('main.auth', h('div.auth-card',
    h('h1', '앱을 열지 못했습니다'),
    h('p.auth-lead', '인터넷이 연결되면 저절로 다시 엽니다. 계속 이 화면이면 다시 시도를 눌러 주세요.'),
    h('div.auth-form', h('button.btn.primary.block', { onclick: () => location.reload() }, '다시 시도')))));
  retryWhenOnline();
});

// 오프라인에서도 화면이 열리도록 앱 파일을 기기에 보관한다(sw.js)
if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('/sw.js').catch(() => { /* 지원 안 하는 환경이면 그냥 둔다 */ });
}

// 기기 저장 공간이 모자랄 때 크롬이 이 앱의 보관 데이터(아직 올라가지 않은 기록 포함)를 지우지 않게 고정을 요청한다.
// 홈 화면에 설치한 앱이면 크롬이 묻지 않고 허락한다. 설치한 뒤에도 적용되도록 열 때마다 요청한다.
if (navigator.storage && navigator.storage.persist) {
  navigator.storage.persist().catch(() => {});
}
