// 체험 모드 저장소: 이 브라우저(localStorage)에만 저장한다. Firebase와 같은 함수 구성.
import { todayStr, shiftDate, isWeekend, defaultPeriod } from './util.js';

const KEY = 'lunch-demo-v2';
const SAMPLE_TEACHERS = ['강다은', '고민수', '권하늘', '김가영', '김민지', '김서연', '김태호', '남궁윤', '노은비', '류진우',
  '문소희', '박준영', '박지현', '배수아', '서동현', '송유진', '신재훈', '안예린', '오세훈', '유하린', '윤성민', '이도윤',
  '이수빈', '이정훈', '임채원', '장미란', '전우진', '정다인', '조현수', '최윤서', '최지훈', '한가람', '허민경', '홍석진', '황보람'];
const SAMPLE_LECTURERS = ['구본혁', '나연주', '마서영', '백승우', '양지민', '편하은'];
const SAMPLE_EMPLOYEES = [['도경민', '행정실'], ['변수정', '행정실'], ['성기철', '시설'], ['염미선', '조리'], ['진영숙', '조리']];

function uid() {
  return Math.random().toString(36).slice(2, 10);
}

function seed() {
  const staff = [
    ...SAMPLE_TEACHERS.map((name) => ({ id: uid(), name, type: 'teacher', memo: '', active: true })),
    ...SAMPLE_LECTURERS.map((name) => ({ id: uid(), name, type: 'lecturer', memo: name === '양지민' ? '방과후' : '', active: true })),
    ...SAMPLE_EMPLOYEES.map(([name, memo]) => ({ id: uid(), name, type: 'employee', memo, active: true })),
  ];
  staff.find((s) => s.name === '김민지').memo = '영어';
  staff.push({ id: uid(), name: '김민지', type: 'teacher', memo: '수학', active: true });
  staff.push({ id: uid(), name: '정은숙', type: 'teacher', memo: '', active: false });

  // 기본 집계 기간 시작일(지난달 21일)부터 어제까지 평일 기록을 조금 채워 둔다
  const meals = {};
  const today = todayStr();
  let d = defaultPeriod(today).from;
  while (d < today) {
    if (!isWeekend(d)) {
      staff.filter((s) => s.active).forEach((s, i) => {
        if ((i * 7 + Number(d.slice(8))) % 5 === 0) return; // 일부는 안 먹은 날
        const id = `${d}_${s.id}`;
        const t = new Date(`${d}T12:${String(5 + (i % 40)).padStart(2, '0')}:00+09:00`);
        meals[id] = { id, date: d, staffId: s.id, name: s.name, type: s.type, memo: s.memo, by: 'kiosk', signed: false, checkedAt: t.toISOString() };
      });
    }
    d = shiftDate(d, 1);
  }
  return {
    staff,
    meals,
    signs: {},
    cancels: [],
    settings: {
      title: '교직원 급식 (체험)', signRequired: false, noMealDays: [],
      types: [
        { id: 'teacher', label: '교사', color: 'navy', price: 5500 },
        { id: 'employee', label: '직원', color: 'umber', price: 5500 },
        { id: 'lecturer', label: '강사', color: 'green', price: 5500 },
        { id: 'guest', label: '외부인', color: 'plum', price: 7000, walkIn: true },
      ],
    },
    users: [{ email: 'admin@school.kr', role: 'admin' }, { email: 'tablet1@kiosk.example.com', role: 'kiosk' }],
  };
}

export function createDemoStore() {
  let data;
  try { data = JSON.parse(localStorage.getItem(KEY)); } catch { data = null; }
  if (!data) data = seed();
  if (!Array.isArray(data.cancels)) data.cancels = [];
  const subs = new Set();
  const save = () => {
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* 저장 공간 부족 등 */ }
    subs.forEach((fn) => fn());
  };
  const sub = (fn) => { subs.add(fn); fn(); return () => subs.delete(fn); };
  const mealOut = (m) => ({ ...m, checkedAt: new Date(m.checkedAt) });
  const cancelOut = (c) => ({ ...c, checkedAt: new Date(c.checkedAt), cancelledAt: new Date(c.cancelledAt) });
  let authCb = () => {};
  let user = JSON.parse(sessionStorage.getItem(KEY + '-user') || 'null');
  const setUser = (u) => {
    user = u;
    sessionStorage.setItem(KEY + '-user', JSON.stringify(u));
    authCb(u);
  };

  return {
    mode: 'demo',
    onAuth(cb) { authCb = cb; setTimeout(() => cb(user), 0); return () => {}; },
    signInAs(role) { setUser({ email: role === 'admin' ? 'admin@school.kr' : 'tablet1@kiosk.example.com', role }); },
    async signIn() { throw Object.assign(new Error('demo'), { code: 'demo' }); },
    async signOut() { setUser(null); },
    /** 체험 모드에는 비밀번호가 없다: 아무 글자나 적으면 통과, 비우면 틀린 것으로 본다 */
    async verifyPassword(pw) { if (!pw) throw Object.assign(new Error('demo'), { code: 'auth/invalid-credential' }); },
    async resetPassword() {},
    async isSetupDone() { return true; },
    async getOwner() { return 'admin@school.kr'; },
    async setupFirstAdmin() {},
    resetDemo() { data = seed(); save(); },

    async listUsers() { return data.users.slice(); },
    async addUser(id, pw, role) {
      const email = id.includes('@') ? id.toLowerCase() : `${id.toLowerCase()}@kiosk.example.com`;
      data.users = data.users.filter((u) => u.email !== email).concat({ email, role });
      save();
      return { email, existed: false };
    },
    async removeUser(email) { data.users = data.users.filter((u) => u.email !== email); save(); },

    watchSettings(cb) { return sub(() => cb({ ...data.settings })); },
    async saveSettings(patch) { Object.assign(data.settings, patch); save(); },

    watchStaff(cb) { return sub(() => cb(data.staff.map((s) => ({ ...s })))); },
    async addStaff(list) {
      list.forEach((p) => data.staff.push({ id: uid(), name: p.name, type: p.type, memo: p.memo || '', active: true }));
      save();
    },
    async updateStaff(id, patch) { Object.assign(data.staff.find((s) => s.id === id), patch); save(); },
    async deleteStaff(id) { data.staff = data.staff.filter((s) => s.id !== id); save(); },

    watchMealsByDate(date, cb) {
      return sub(() => cb(Object.values(data.meals).filter((m) => m.date === date).map(mealOut), false));
    },
    async getMealsInRange(from, to) {
      return Object.values(data.meals).filter((m) => m.date >= from && m.date <= to).map(mealOut);
    },
    /** 식사 기록 개수. staffId를 주면 그 사람 것만 */
    async countMeals(staffId) {
      return Object.values(data.meals).filter((m) => !staffId || m.staffId === staffId).length;
    },
    async getSignsInRange(from, to) {
      const out = {};
      Object.entries(data.signs).forEach(([id, s]) => { if (s.date >= from && s.date <= to) out[id] = s.data; });
      return out;
    },
    checkIn({ date, staff, by, sign }) {
      const id = `${date}_${staff.id}`;
      if (data.meals[id]) {
        return { id, done: Promise.reject(Object.assign(new Error('already'), { code: 'already-exists' })) };
      }
      data.meals[id] = {
        id, date, staffId: staff.id, name: staff.name, type: staff.type, memo: staff.memo || '',
        by, signed: !!sign, checkedAt: new Date().toISOString(),
      };
      if (sign) data.signs[id] = { date, data: sign };
      save();
      return { id, done: Promise.resolve() };
    },
    async cancelMeal(meal, by = 'kiosk') {
      const m = data.meals[meal.id];
      if (!m) return;
      delete data.meals[meal.id];
      delete data.signs[meal.id];
      data.cancels.push({
        id: uid(), date: m.date, staffId: m.staffId, mealId: m.id, name: m.name, type: m.type, memo: m.memo || '',
        checkedAt: m.checkedAt, cancelledAt: new Date().toISOString(), by,
      });
      save();
    },
    watchCancelsByDate(date, cb) {
      return sub(() => cb(data.cancels.filter((c) => c.date === date).map(cancelOut)));
    },
  };
}
