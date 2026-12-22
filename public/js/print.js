// 인쇄: 일별 확인부(세로), 기간 서명부(가로)
import { esc, dateLabel, timeStr, TYPES, TYPE_KEYS, typeCountText, byName, won, isWeekend, periodLabel } from './util.js';
import { priceOf, dayHeadText } from './month.js';

const okSign = (s) => typeof s === 'string' && /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(s);

function approval() {
  return `<table class="p-approval"><tr><th rowspan="2">결<br>재</th><th>담당</th><th>확인</th></tr><tr><td></td><td></td></tr></table>`;
}

async function run(html, orientation) {
  const root = document.getElementById('print-root');
  root.innerHTML = html;
  const style = document.createElement('style');
  style.textContent = `@page { size: A4 ${orientation}; margin: 10mm; }`;
  document.head.append(style);
  document.body.classList.add('printing');
  await Promise.all([...root.querySelectorAll('img')].map((i) => (i.decode ? i.decode().catch(() => {}) : null)));
  const done = () => {
    document.body.classList.remove('printing');
    root.innerHTML = '';
    style.remove();
    window.removeEventListener('afterprint', done);
  };
  window.addEventListener('afterprint', done);
  window.print();
}

export function printDaily({ date, meals, cancels = [], settings, signs }) {
  const title = settings.title || '교직원 급식';
  const list = meals.slice().sort((a, b) => TYPE_KEYS.indexOf(a.type) - TYPE_KEYS.indexOf(b.type) || byName(a, b));
  const amount = meals.reduce((s, m) => s + priceOf(settings, m.type), 0);
  const rows = list.map((m, i) => `<tr>
    <td class="c">${i + 1}</td>
    <td class="c">${esc(TYPES[m.type] || m.type)}</td>
    <td>${esc(m.name)}</td>
    <td>${esc(m.memo || '')}</td>
    <td class="c">${esc(timeStr(m.checkedAt))}${m.by === 'admin' ? ' *' : ''}</td>
    <td class="sign">${okSign(signs[m.id]) ? `<img src="${signs[m.id]}" alt="">` : ''}</td>
  </tr>`).join('');
  // 확인했다가 취소한 기록은 표 아래에 적는다
  const undone = cancels.slice().sort((a, b) => a.cancelledAt - b.cancelledAt)
    .map((c) => `${esc(c.name)}${c.memo ? `(${esc(c.memo)})` : ''} ${esc(timeStr(c.checkedAt))} 확인 → ${esc(timeStr(c.cancelledAt))} 취소${c.by === 'admin' ? '(관리자)' : ''}`);
  const html = `<div class="sheet daily">
    <div class="p-head">
      <div><h1>교직원 급식 확인부</h1><p class="p-sub">${esc(dateLabel(date, true))}, ${esc(title)}</p></div>
      ${approval()}
    </div>
    <table class="p-tbl">
      <thead><tr><th style="width:9mm">번호</th><th style="width:13mm">구분</th><th style="width:30mm">이름</th><th style="width:28mm">비고</th><th style="width:18mm">시각</th><th>서명</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="6" class="c">기록 없음</td></tr>'}</tbody>
    </table>
    <p class="p-total">${meals.length ? typeCountText(meals) + ', ' : ''}합계 ${meals.length}명${amount ? `, 금액 ${won(amount)}` : ''}</p>
    <p class="p-note">* 표시는 관리자가 나중에 추가한 기록입니다.</p>
    ${undone.length ? `<p class="p-note">취소한 기록 ${undone.length}건: ${undone.join(', ')}</p>` : ''}
  </div>`;
  return run(html, 'portrait');
}

export function printPeriod({ from, to, md, settings, signs }) {
  const title = settings.title || '교직원 급식';
  const dayHead = md.days.map((d, i) => `<th class="d${isWeekend(d) ? ' we' : ''}">${esc(dayHeadText(md.days, i))}<br><small>${esc(dateLabel(d).slice(-2, -1))}</small></th>`).join('');
  const used = md.typeKeys.filter((t) => md.rows.some((r) => r.type === t));
  let n = 0;
  const body = md.typeKeys.map((t) => md.rows.filter((r) => r.type === t).map((r) => {
    n += 1;
    const cells = md.days.map((d) => {
      const meal = r.byDate.get(d);
      if (!meal) return '<td class="m"></td>';
      const s = signs[meal.id];
      const n = r.nByDate.get(d);
      return `<td class="m">${okSign(s) && n === 1 ? `<img src="${s}" alt="">` : n > 1 ? n : '○'}</td>`;
    }).join('');
    return `<tr><td class="c">${n}</td><td class="c">${esc(TYPES[r.type] || r.type)}</td><td class="nm">${esc(r.name)}${r.memo ? `<small>${esc(r.memo)}</small>` : ''}</td>${cells}<td class="c">${r.count}</td><td class="r">${r.amount ? won(r.amount) : ''}</td></tr>`;
  }).join('')).join('');
  const per = md.days.map((d) => `<td class="c">${md.perDay.get(d) || ''}</td>`).join('');
  const html = `<div class="sheet monthly">
    <div class="p-head">
      <div><h1>${esc(periodLabel(from, to))} 교직원 급식 서명부</h1>
      <p class="p-sub">${esc(title)}, 1회 단가 ${(used.length ? used : TYPE_KEYS.slice(0, 1)).map((t) => `${TYPES[t] || t} ${won(priceOf(settings, t))}`).join(', ')}</p></div>
      ${approval()}
    </div>
    <table class="p-tbl p-month">
      <thead><tr><th style="width:7mm">번호</th><th style="width:9mm">구분</th><th style="width:22mm">이름</th>${dayHead}<th style="width:9mm">횟수</th><th style="width:17mm">금액</th></tr></thead>
      <tbody>${body || `<tr><td colspan="${md.days.length + 5}" class="c">기록 없음</td></tr>`}</tbody>
      <tfoot><tr><td colspan="3" class="c">날짜별 인원</td>${per}<td class="c">${md.totals.all.count}</td><td class="r">${won(md.totals.all.amount)}</td></tr></tfoot>
    </table>
    <p class="p-total">${md.typeKeys.filter((t) => md.totals[t].count).map((t) => `${TYPES[t] || t} ${md.totals[t].people}명 ${md.totals[t].count}회 ${won(md.totals[t].amount)}`).concat(`합계 ${won(md.totals.all.amount)}`).join(', ')}</p>
  </div>`;
  return run(html, 'landscape');
}
