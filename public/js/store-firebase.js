// Firebase(Firestore + Auth) 저장소
import { initializeApp, deleteApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  signOut, sendPasswordResetEmail, reauthenticateWithCredential, EmailAuthProvider,
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, collection, query, where,
  onSnapshot, writeBatch, serverTimestamp, getCountFromServer,
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';
import { toEmail } from './util.js';

const ROLE_WAIT_MS = 5000;
const LATE_UPLOAD_MS = 60 * 1000;
const readLocal = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const writeLocal = (k, v) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch { /* 저장 공간 없음 */ } };
const RETRY_MIN_MS = 5000;
const RETRY_MAX_MS = 5 * 60 * 1000;
/**
 * 실시간 구독. 서버가 구독을 끊으면(하루 한도 초과, 일시 오류 등) Firestore는 스스로 다시 잇지 않는다.
 * 화면은 마지막 상태로 두고, 5초부터 5분까지 간격을 늘려 가며 다시 구독한다.
 */
function live(what, ref, options, next) {
  let off = () => {};
  let timer = 0;
  let wait = RETRY_MIN_MS;
  let stopped = false;
  const start = () => {
    off = onSnapshot(ref, options, (s) => { wait = RETRY_MIN_MS; next(s); }, (e) => {
      console.warn(`[${what}]`, e && e.code, e && e.message);
      if (stopped) return;
      timer = setTimeout(start, wait);
      wait = Math.min(wait * 2, RETRY_MAX_MS);
    });
  };
  start();
  return () => { stopped = true; clearTimeout(timer); off(); };
}

export function createFirebaseStore(config) {
  const app = initializeApp(config);
  const auth = getAuth(app);
  const db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  });

  const toDate = (t) => (t && t.toDate ? t.toDate() : null);
  /** 서버 시각은 오프라인 기록이면 연결된 시각이 된다. 늦게 올라간 기록만 태블릿이 적은 시각을 쓴다. */
  const shownTime = (server, tapped) => {
    const s = toDate(server) || new Date();
    const t = toDate(tapped);
    return t && t <= s && s - t > LATE_UPLOAD_MS ? t : s;
  };
  const mealFrom = (d) => {
    const v = d.data({ serverTimestamps: 'estimate' });
    return { id: d.id, ...v, checkedAt: shownTime(v.checkedAt, v.tappedAt), pending: d.metadata.hasPendingWrites };
  };
  const cancelFrom = (d) => {
    const v = d.data({ serverTimestamps: 'estimate' });
    return { id: d.id, ...v, checkedAt: toDate(v.checkedAt), cancelledAt: shownTime(v.cancelledAt, v.tappedAt) };
  };

  let authCb = () => {};
  let paused = false;
  let authSeq = 0;
  async function emitUser(u) {
    if (paused) return;
    const my = ++authSeq; // 역할을 읽는 사이에 로그아웃하거나 계정이 바뀌면 늦게 온 답은 버린다
    if (!u) return authCb(null);
    const email = (u.email || '').toLowerCase();
    // 오프라인에서 다시 열 때를 위해 역할을 기기에 적어 둔다
    const key = 'lunch-role:' + email;
    const saved = readLocal(key);
    const fresh = getDoc(doc(db, 'users', email)).then((snap) => {
      const role = snap.exists() ? snap.data().role : null;
      writeLocal(key, role);
      return role;
    });
    try {
      // 적어 둔 역할이 있으면 인터넷이 느려도 오래 기다리지 않는다
      const role = saved
        ? await Promise.race([fresh, new Promise((r) => setTimeout(() => r(saved), ROLE_WAIT_MS))]).catch(() => saved)
        : await fresh;
      if (my === authSeq) authCb({ email, role });
    } catch (e) {
      if (my === authSeq) authCb({ email, role: null, error: e });
    }
  }

  return {
    mode: 'firebase',

    // ── 로그인 ──
    onAuth(cb) {
      authCb = cb;
      return onAuthStateChanged(auth, emitUser);
    },
    signIn: (id, pw) => signInWithEmailAndPassword(auth, toEmail(id), pw),
    signOut: () => signOut(auth),
    /** 지금 로그인한 계정의 비밀번호가 맞는지 서버에 확인한다(관리 화면 잠금 풀기). 틀리면 오류 */
    async verifyPassword(pw) {
      const u = auth.currentUser;
      if (!u) throw Object.assign(new Error('not signed in'), { code: 'auth/invalid-credential' });
      await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, pw));
    },
    resetPassword: (email) => sendPasswordResetEmail(auth, email),

    async isSetupDone() {
      const snap = await getDoc(doc(db, 'meta', 'setup'));
      return snap.exists();
    },
    /** 주인(처음 만든 관리자) 이메일. 이 계정은 관리 화면에서 권한을 뺄 수 없다 */
    async getOwner() {
      const snap = await getDoc(doc(db, 'meta', 'setup'));
      return (snap.exists() && snap.data().by) || null;
    },

    /** 최초 관리자 등록: 계정 생성 → users 문서와 meta/setup을 한 번에 쓴다 */
    async setupFirstAdmin(email, pw, title) {
      email = email.trim().toLowerCase();
      paused = true; // 역할 문서가 생기기 전 '미등록 계정' 화면이 잠깐 뜨지 않도록
      try {
        try {
          await createUserWithEmailAndPassword(auth, email, pw);
        } catch (e) {
          if (e.code !== 'auth/email-already-in-use') throw e;
          await signInWithEmailAndPassword(auth, email, pw);
        }
        const b = writeBatch(db);
        b.set(doc(db, 'users', email), { role: 'admin', createdAt: serverTimestamp() });
        b.set(doc(db, 'meta', 'setup'), { by: email, at: serverTimestamp() });
        await b.commit();
        await setDoc(doc(db, 'settings', 'main'), {
          title: title || '교직원 급식', priceTeacher: 0, priceEmployee: null, priceLecturer: null, signRequired: false, noMealDays: [],
        }, { merge: true });
      } finally {
        paused = false;
      }
      await emitUser(auth.currentUser);
    },

    // ── 계정 ──
    async listUsers() {
      const snap = await getDocs(collection(db, 'users'));
      return snap.docs.map((d) => ({ email: d.id, ...d.data() }));
    },
    /** 다른 계정 만들기: 보조 앱으로 만들어 지금 로그인한 관리자는 그대로 둔다 */
    async addUser(id, pw, role) {
      const email = toEmail(id);
      let existed = false;
      if (pw) {
        const second = initializeApp(config, 'second-' + Date.now());
        try {
          await createUserWithEmailAndPassword(getAuth(second), email, pw);
        } catch (e) {
          if (e.code !== 'auth/email-already-in-use') throw e;
          existed = true;
        } finally {
          await deleteApp(second).catch(() => {});
        }
      }
      await setDoc(doc(db, 'users', email), { role, createdAt: serverTimestamp() });
      return { email, existed };
    },
    removeUser: (email) => deleteDoc(doc(db, 'users', email)),

    // ── 설정 ──
    watchSettings(cb) {
      return live('settings', doc(db, 'settings', 'main'), {}, (s) => cb(s.exists() ? s.data() : {}));
    },
    saveSettings: (patch) => setDoc(doc(db, 'settings', 'main'), patch, { merge: true }),

    // ── 명단 ──
    watchStaff(cb) {
      return live('staff', collection(db, 'staff'), {}, (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() }))));
    },
    addStaff(list) {
      const b = writeBatch(db);
      for (const p of list) {
        b.set(doc(collection(db, 'staff')), {
          name: p.name, type: p.type, memo: p.memo || '', active: true, createdAt: serverTimestamp(),
        });
      }
      return b.commit();
    },
    updateStaff: (id, patch) => updateDoc(doc(db, 'staff', id), patch),
    deleteStaff: (id) => deleteDoc(doc(db, 'staff', id)),

    // ── 식사 기록 ──
    watchMealsByDate(date, cb) {
      const q = query(collection(db, 'meals'), where('date', '==', date));
      return live('meals', q, { includeMetadataChanges: true }, (s) => cb(s.docs.map(mealFrom), s.metadata.hasPendingWrites));
    },
    async getMealsInRange(from, to) {
      const q = query(collection(db, 'meals'), where('date', '>=', from), where('date', '<=', to));
      const s = await getDocs(q);
      return s.docs.map(mealFrom);
    },
    /**
     * 식사 기록 개수(서버에서 세기만 하고 문서는 읽지 않는다). staffId를 주면 그 사람 것만.
     * 서버에 이미 올라간 기록만 센다. 인터넷이 끊겨 있으면 오류.
     */
    async countMeals(staffId) {
      const base = collection(db, 'meals');
      const s = await getCountFromServer(staffId ? query(base, where('staffId', '==', staffId)) : base);
      return s.data().count;
    },
    async getSignsInRange(from, to) {
      const q = query(collection(db, 'signs'), where('date', '>=', from), where('date', '<=', to));
      const s = await getDocs(q);
      const out = {};
      s.docs.forEach((d) => { out[d.id] = d.data().data; });
      return out;
    },

    /**
     * 체크 기록. 문서 ID를 '날짜_교직원ID'로 둬서 같은 날 두 번 기록되지 않는다.
     * 연결이 끊겨 있으면 기록은 기기에 남았다가 연결되면 올라간다.
     */
    checkIn({ date, staff, by, sign }) {
      const id = `${date}_${staff.id}`;
      const b = writeBatch(db);
      b.set(doc(db, 'meals', id), {
        date, staffId: staff.id, name: staff.name, type: staff.type, memo: staff.memo || '',
        by, signed: !!sign, checkedAt: serverTimestamp(), tappedAt: new Date(),
      });
      if (sign) b.set(doc(db, 'signs', id), { date, data: sign });
      return { id, done: b.commit() };
    },
    /**
     * 기록 취소: 식사 기록을 지우고, 언제 확인했다가 언제 취소했는지를 cancels에 남긴다(같은 묶음).
     * 서버가 취소를 거절하면 취소 기록도 함께 되돌아간다.
     */
    cancelMeal(meal, by = 'kiosk') {
      const b = writeBatch(db);
      b.delete(doc(db, 'meals', meal.id));
      if (meal.signed) b.delete(doc(db, 'signs', meal.id));
      b.set(doc(collection(db, 'cancels')), {
        date: meal.date, staffId: meal.staffId, mealId: meal.id,
        name: meal.name, type: meal.type, memo: meal.memo || '',
        checkedAt: meal.checkedAt, cancelledAt: serverTimestamp(), tappedAt: new Date(), by,
      });
      return b.commit();
    },
    watchCancelsByDate(date, cb) {
      const q = query(collection(db, 'cancels'), where('date', '==', date));
      return live('cancels', q, {}, (s) => cb(s.docs.map(cancelFrom)));
    },
  };
}
