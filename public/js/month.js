// 기간 집계 계산(시작일~끝나는 날): 화면, 인쇄, 엑셀이 같이 쓴다
import { daysBetween, parseDate, isWeekend, TYPE_KEYS, TYPE_INFO, byName, isWalkInId } from './util.js';

/** 1회 단가. 비워 둔 구분은 맨 위 구분의 단가를 따른다. (설정은 applyTypes로 이미 반영됨) */
export function priceOf(_settings, type) {
  const first = TYPE_INFO[TYPE_KEYS[0]];
  const base = first && first.price != null ? first.price : 0;
  const t = TYPE_INFO[type];
  return t && t.price != null ? t.price : base;
}

/** 표 머리의 날짜 글자. 첫 칸과 달이 바뀌는 칸은 '12/1'처럼 달을 붙인다. */
export function dayHeadText(days, i) {
  const { m, d } = parseDate(days[i]);
  return i === 0 || days[i].slice(0, 7) !== days[i - 1].slice(0, 7) ? `${m}/${d}` : String(d);
}

/**
 * from~to(둘 다 포함) 기간의 집계
 * @returns {{ days: string[], rows: object[], perDay: Map, totals: object }}
 * rows: { key, name, memo, type, inactive, walkIn, byDate: Map(date→meal), nByDate: Map(date→횟수), count, amount }
 * typeKeys: 표에 나올 구분 순서(지금 구분 + 기록에만 남은 지운 구분)
 */
export function buildPeriod(from, to, allMeals, staff, settings) {
  const meals = allMeals.filter((m) => m.date >= from && m.date <= to);
  const noMeal = new Set(settings.noMealDays || []);
  const recordDays = new Set(meals.map((m) => m.date));
  const days = daysBetween(from, to).filter((d) => recordDays.has(d) || (!isWeekend(d) && !noMeal.has(d)));

  const rowsMap = new Map();
  for (const s of staff) {
    if (s.active === false) continue;
    rowsMap.set(s.id, { key: s.id, name: s.name, memo: s.memo || '', type: s.type, inactive: false, walkIn: false, byDate: new Map(), nByDate: new Map(), count: 0, amount: 0 });
  }
  const staffById = new Map(staff.map((s) => [s.id, s]));
  const perDay = new Map();
  for (const m of meals) {
    // 이름을 적어 기록한 사람은 구분, 이름, 비고가 같으면 한 줄로 모은다
    const walkIn = isWalkInId(m.staffId);
    const key = walkIn ? `w|${m.type}|${m.name}|${m.memo || ''}` : m.staffId;
    let r = rowsMap.get(key);
    if (!r) {
      const s = walkIn ? null : staffById.get(m.staffId);
      r = {
        key, name: s ? s.name : m.name, memo: s ? s.memo || '' : m.memo || '',
        type: s ? s.type : m.type, inactive: !walkIn, walkIn, byDate: new Map(), nByDate: new Map(), count: 0, amount: 0,
      };
      rowsMap.set(key, r);
    }
    r.byDate.set(m.date, m);
    r.nByDate.set(m.date, (r.nByDate.get(m.date) || 0) + 1);
    r.count += 1;
    r.amount += priceOf(settings, m.type); // 체크할 때의 구분으로 계산
    perDay.set(m.date, (perDay.get(m.date) || 0) + 1);
  }

  const typeKeys = [...TYPE_KEYS];
  for (const r of rowsMap.values()) if (!typeKeys.includes(r.type)) typeKeys.push(r.type);
  for (const m of meals) if (!typeKeys.includes(m.type)) typeKeys.push(m.type);
  const rows = [...rowsMap.values()].sort((a, b) => typeKeys.indexOf(a.type) - typeKeys.indexOf(b.type) || byName(a, b));
  const totals = { all: { people: 0, count: 0, amount: 0 } };
  for (const t of typeKeys) totals[t] = { people: 0, count: 0, amount: 0 };
  for (const m of meals) {
    const t = totals[m.type];
    t.count += 1;
    t.amount += priceOf(settings, m.type);
    totals.all.count += 1;
    totals.all.amount += priceOf(settings, m.type);
  }
  for (const t of typeKeys) totals[t].people = rows.filter((r) => r.type === t && r.count).length;
  totals.all.people = rows.filter((r) => r.count).length;
  return { days, rows, perDay, totals, typeKeys };
}
