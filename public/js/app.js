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
  cleanup = fn(host) || null;
}

// /kiosk 주소는 관리자 계정이어도 체크 화면을 연다(급식실에 둘 화면)
const KIOSK_PATH = /^\/kiosk\/?$/;
const isKioskPage = () => KIOSK_PATH.test(location.pathname) || location.hash === '#kiosk';
const go = (hash, path) => {
  if (path && location.pathname !== path) { location.assign(path + hash); return; }
  if (location.hash === hash) route(); else location.hash = hash;
};

async function route() {
  if (!user) {
    if (DEMO) return mount(demoLogin);
    let done = true;
    try { done = await store.isSetupDone(); } catch { /* 연결이 없으면 로그인 화면 */ }
    return mount(done ? loginView : setupView);
  }
  if (!user.role) return mount(user.error && isNetError(user.error) ? waitNetView : unregisteredView);
  const ctx = { store, user, go, demo: DEMO };
  if (user.role === 'admin' && !isKioskPage()) return mount((el) => renderAdmin(el, ctx));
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
      try { await store.signIn(id.value, pw.value); } catch (ex) { err.textContent = friendlyError(ex); btn.disabled = false; }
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

function unregisteredView(el) {
  el.append(shell('등록되지 않은 계정', null,
    h('p.auth-lead', `${displayId(user.email)} 계정은 아직 급식 확인 앱에 등록되지 않았습니다. 관리자에게 등록을 요청하세요.`),
    user.error ? h('p.form-error', friendlyError(user.error)) : null,
    h('button.btn.block', { onclick: () => store.signOut() }, '로그아웃')));
}

function demoLogin(el) {
  el.append(shell('교직원 급식 확인 체험', '데이터는 이 브라우저에만 저장됩니다. 예시 명단이 들어 있습니다.',
    h('div.auth-form',
      h('button.btn.primary.block', { onclick: () => { location.hash = ''; store.signInAs('admin'); } }, '관리자로 시작'),
      h('button.btn.block', { onclick: () => { location.hash = '#kiosk'; store.signInAs('kiosk'); } }, '체크 태블릿으로 시작'))));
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
