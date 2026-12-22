// 월별 집계 계산: 화면, 인쇄, 엑셀이 같이 쓴다
import { daysOfMonth, isWeekend, TYPE_KEYS, byName } from './util.js';

// 구분별 단가 칸. 교사 외 구분은 비워 두면 교사 단가를 따른다.
export const PRICE_FIELD = { teacher: 'priceTeacher', employee: 'priceEmployee', lecturer: 'priceLecturer' };

export function priceOf(settings, type) {
  const t = Number(settings.priceTeacher) || 0;
  const v = type === 'teacher' ? null : settings[PRICE_FIELD[type]];
  return v == null || v === '' ? t : Number(v) || 0;
}

/**
 * @returns {{ days: string[], rows: object[], perDay: Map, totals: object }}
 * rows: { key, name, memo, type, inactive, byDate: Map(date→meal), count, amount }
 */
export function buildMonth(ym, meals, staff, settings) {
  const noMeal = new Set(settings.noMealDays || []);
  const recordDays = new Set(meals.map((m) => m.date));
  const days = daysOfMonth(ym).filter((d) => recordDays.has(d) || (!isWeekend(d) && !noMeal.has(d)));

  const rowsMap = new Map();
  for (const s of staff) {
    if (s.active === false) continue;
    rowsMap.set(s.id, { key: s.id, name: s.name, memo: s.memo || '', type: s.type, inactive: false, byDate: new Map(), count: 0, amount: 0 });
  }
  const staffById = new Map(staff.map((s) => [s.id, s]));
  const perDay = new Map();
  for (const m of meals) {
    let r = rowsMap.get(m.staffId);
    if (!r) {
      const s = staffById.get(m.staffId);
      r = {
        key: m.staffId, name: s ? s.name : m.name, memo: s ? s.memo || '' : m.memo || '',
        type: s ? s.type : m.type, inactive: true, byDate: new Map(), count: 0, amount: 0,
      };
      rowsMap.set(m.staffId, r);
    }
    r.byDate.set(m.date, m);
    r.count += 1;
    r.amount += priceOf(settings, m.type); // 체크할 때의 구분으로 계산
    perDay.set(m.date, (perDay.get(m.date) || 0) + 1);
  }

  const rows = [...rowsMap.values()].sort((a, b) => TYPE_KEYS.indexOf(a.type) - TYPE_KEYS.indexOf(b.type) || byName(a, b));
  const totals = { all: { people: 0, count: 0, amount: 0 } };
  for (const t of TYPE_KEYS) totals[t] = { people: 0, count: 0, amount: 0 };
  for (const m of meals) {
    const t = totals[m.type] || totals.teacher;
    t.count += 1;
    t.amount += priceOf(settings, m.type);
    totals.all.count += 1;
    totals.all.amount += priceOf(settings, m.type);
  }
  for (const t of TYPE_KEYS) totals[t].people = new Set(meals.filter((m) => m.type === t).map((m) => m.staffId)).size;
  totals.all.people = new Set(meals.map((m) => m.staffId)).size;
  return { days, rows, perDay, totals };
}
