// Firebase(Firestore + Auth) 저장소
import { initializeApp, deleteApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  signOut, sendPasswordResetEmail,
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, collection, query, where,
  onSnapshot, writeBatch, serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';
import { toEmail } from './util.js';

export function createFirebaseStore(config) {
  const app = initializeApp(config);
  const auth = getAuth(app);
  const db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  });

  const mealFrom = (d) => {
    const v = d.data({ serverTimestamps: 'estimate' });
    return { id: d.id, ...v, checkedAt: v.checkedAt ? v.checkedAt.toDate() : new Date() };
  };

  let authCb = () => {};
  let paused = false;
  async function emitUser(u) {
    if (paused) return;
    if (!u) return authCb(null);
    const email = (u.email || '').toLowerCase();
    try {
      const snap = await getDoc(doc(db, 'users', email));
      authCb({ email, role: snap.exists() ? snap.data().role : null });
    } catch (e) {
      authCb({ email, role: null, error: e });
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
    resetPassword: (email) => sendPasswordResetEmail(auth, email),

    async isSetupDone() {
      const snap = await getDoc(doc(db, 'meta', 'setup'));
      return snap.exists();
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
      return onSnapshot(doc(db, 'settings', 'main'), (s) => cb(s.exists() ? s.data() : {}), () => cb({}));
    },
    saveSettings: (patch) => setDoc(doc(db, 'settings', 'main'), patch, { merge: true }),

    // ── 명단 ──
    watchStaff(cb) {
      return onSnapshot(collection(db, 'staff'), (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() }))));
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
      return onSnapshot(q, { includeMetadataChanges: true }, (s) => cb(s.docs.map(mealFrom), s.metadata.hasPendingWrites));
    },
    async getMealsInRange(from, to) {
      const q = query(collection(db, 'meals'), where('date', '>=', from), where('date', '<=', to));
      const s = await getDocs(q);
      return s.docs.map(mealFrom);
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
        by, signed: !!sign, checkedAt: serverTimestamp(),
      });
      if (sign) b.set(doc(db, 'signs', id), { date, data: sign });
      return { id, done: b.commit() };
    },
    cancelMeal(meal) {
      const b = writeBatch(db);
      b.delete(doc(db, 'meals', meal.id));
      if (meal.signed) b.delete(doc(db, 'signs', meal.id));
      return b.commit();
    },
  };
}
