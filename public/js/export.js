// 엑셀(.xlsx) 내려받기. SheetJS는 누를 때만 불러온다.
import { TYPES, timeStr, dateLabel, parseDate, periodLabel } from './util.js';
import { priceOf } from './month.js';

const XLSX_URL = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs';

export async function downloadPeriodXlsx(from, to, md, meals, settings) {
  const XLSX = await import(XLSX_URL);

  // 1. 집계표: 이름 × 날짜 (기간이 두 달에 걸치므로 날짜마다 달을 붙인다)
  const dayHead = (d) => { const { m, d: dd } = parseDate(d); return `${m}/${dd}(${dateLabel(d).slice(-2, -1)})`; };
  const head = ['구분', '이름', '비고', ...md.days.map(dayHead), '횟수', '단가', '금액'];
  const rows = md.rows.map((r) => [
    TYPES[r.type] || r.type, r.name, r.memo + (r.inactive ? (r.memo ? ', ' : '') + '비활성' : ''),
    ...md.days.map((d) => (r.byDate.has(d) ? (r.nByDate.get(d) > 1 ? r.nByDate.get(d) : 'O') : '')),
    r.count, priceOf(settings, r.type), r.amount,
  ]);
  const perDay = ['', '날짜별 인원', '', ...md.days.map((d) => md.perDay.get(d) || 0), md.totals.all.count, '', md.totals.all.amount];
  const sheet1 = XLSX.utils.aoa_to_sheet([
    [`${periodLabel(from, to)} 교직원 급식 집계 (${settings.title || '교직원 급식'})`],
    [],
    head,
    ...rows,
    perDay,
    [],
    ...md.typeKeys.filter((t) => md.totals[t].count).map((t) => [TYPES[t] || t, `${md.totals[t].people}명`, `${md.totals[t].count}회`, md.totals[t].amount]),
    ['합계', `${md.totals.all.people}명`, `${md.totals.all.count}회`, md.totals.all.amount],
  ]);
  sheet1['!cols'] = [{ wch: 6 }, { wch: 10 }, { wch: 10 }, ...md.days.map(() => ({ wch: 8 })), { wch: 6 }, { wch: 8 }, { wch: 10 }];
  sheet1['!freeze'] = { xSplit: 3, ySplit: 3 };

  // 2. 상세 기록
  const detail = meals.slice().sort((a, b) => a.date.localeCompare(b.date) || a.checkedAt - b.checkedAt).map((x) => [
    x.date, timeStr(x.checkedAt), TYPES[x.type] || x.type, x.name, x.memo || '',
    x.by === 'admin' ? '관리자 추가' : x.signed ? '서명' : '태블릿', priceOf(settings, x.type),
  ]);
  const sheet2 = XLSX.utils.aoa_to_sheet([['날짜', '시각', '구분', '이름', '비고', '방식', '금액'], ...detail]);
  sheet2['!cols'] = [{ wch: 12 }, { wch: 7 }, { wch: 6 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 8 }];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, sheet1, '기간 집계');
  XLSX.utils.book_append_sheet(wb, sheet2, '상세 기록');
  XLSX.writeFile(wb, `급식집계_${from}_${to}.xlsx`);
}
