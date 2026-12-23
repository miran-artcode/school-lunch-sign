// 행운 도장 놀이의 도장 16점: 마음 네 가지(평안, 용기, 복, 인연)마다 전통 길상 문양 네 점.
// 뜻풀이(why)는 옛 그림과 글에서 실제로 전해 오는 풀이만 쓴다. 지어낸 운세는 넣지 않는다.
// 저장된 도장은 id로 기억하므로 id는 바꾸지 않는다.

const INK = '#D3352E'; // 인주
const CUT = '#FFF9EF'; // 새긴 자리에 비치는 종이

/** 마음마다 도장 테두리 모양이 다르다 */
export const WISHES = [
  { id: 'calm', n: '평안', obj: '을', hint: '숨을 고르고 싶어요', frame: '<circle cx="50" cy="50" r="47"/>' },
  { id: 'brave', n: '용기', obj: '를', hint: '힘이 필요해요', frame: '<rect x="4" y="4" width="92" height="92" rx="7"/>' },
  { id: 'luck', n: '복', obj: '을', hint: '좋은 일을 바라요', frame: '<path d="M30 4h40l26 26v40L70 96H30L4 70V30z" stroke-linejoin="round"/>' },
  { id: 'tie', n: '인연', obj: '을', hint: '사람이 고마워요', frame: '<rect x="9" y="3" width="82" height="94" rx="38"/>' },
];

// 그림은 100×100 칸 안에 그린다. 기본은 선(굵기 4), .f는 채움, .r은 채운 자리 위에 다시 붉게 긋는 선.
export const SEALS = [
  // ── 평안 ──
  { id: 'bamboo', wish: 'calm', n: '대나무', mean: '별일 없이 평안한 하루',
    why: '"대나무가 평안을 알린다(죽보평안)"는 옛말이 있어 안부를 전하는 그림에 그렸습니다.',
    d: '<path d="M42 84V66M42 61V42M42 37V18M60 84V72M60 67V50M60 45V30" stroke-width="6"/><path class="f" d="M45 40c8-10 17-12 27-10-7 8-16 12-27 10zM39 63c-8-9-16-11-24-9 5 8 14 12 24 9zM63 70c6-8 13-10 21-8-5 7-12 10-21 8zM39 38c-5-9-12-13-20-13 3 8 10 13 20 13zM45 20c5-7 12-9 20-7-5 6-12 9-20 7z"/>' },
  { id: 'lotus', wish: 'calm', n: '연꽃', mean: '흐트러지지 않는 맑은 마음',
    why: '진흙에서 자라도 흙이 묻지 않아, 어수선한 곳에서도 맑은 마음을 뜻합니다.',
    d: '<path class="f" d="M50 20c11 11 14 27 0 44-14-17-11-33 0-44z"/><path class="f" d="M31 30c10 6 14 18 15 34-14-5-20-18-15-34zM69 30c-10 6-14 18-15 34 14-5 20-18 15-34z"/><path class="f" d="M14 45c13 0 22 7 28 20-14 3-25-5-28-20zM86 45c-13 0-22 7-28 20 14 3 25-5 28-20z"/><path d="M24 75c8-5 14 5 26 0s18 5 26 0M36 84c6-3 9 3 14 0s8 3 14 0"/>' },
  { id: 'vase', wish: 'calm', n: '꽃병', mean: '자리를 지키는 평온함',
    why: '병(甁)과 평안의 평(平)은 중국어로 소리가 같아, 꽃병 그림에 평안을 빌었습니다.',
    d: '<path class="f" d="M41 46h18v7c10 4 15 11 15 19 0 8-6 13-13 15H39c-7-2-13-7-13-15 0-8 5-15 15-19z"/><path class="r" d="M29 66c7 5 14-5 21 0s14 5 21 0M31 76h38"/><path d="M50 45V25M50 38c-3-8-9-11-15-11M50 40c3-7 8-9 14-9"/><circle class="f" cx="50" cy="19" r="7"/><circle class="f" cx="31" cy="26" r="5.5"/><circle class="f" cx="68" cy="30" r="5.5"/>' },
  { id: 'mountain', wish: 'calm', n: '산', mean: '흔들리지 않는 든든함',
    why: '오래도록 변하지 않는 열 가지, 십장생 가운데 하나로 병풍에 그렸습니다.',
    d: '<path class="f" d="M12 68 34 36l10 13 14-23 30 42z"/><path class="r" d="M34 36l-5 14 6 5M58 26l-5 19 8 7-3 9"/><path d="M20 77c7-4 11 4 18 0s11 4 18 0 11 4 18 0M33 86c6-3 9 3 17 0s10 3 17 0"/><circle class="f" cx="76" cy="27" r="7"/>' },
  // ── 용기 ──
  { id: 'carp', wish: 'brave', n: '잉어', mean: '거슬러 오르는 힘',
    why: '거센 물살의 용문을 뛰어오르면 용이 된다는 이야기에서 "등용문"이 나왔습니다.',
    d: '<path class="f" d="M69 17c12 9 12 27 1 40-6 7-13 11-21 14-1 7-5 13-12 17 0-6-1-9-4-12-5 1-10 0-15-4 8-2 13-6 17-11 1-20 14-38 34-44z"/><circle cx="67" cy="29" r="2.6" fill="#D3352E" stroke="none"/><path class="r" d="M57 27c1 7 6 12 14 13M48 38c5 0 9 4 10 9M42 48c5 0 8 4 9 9M52 50c4 0 7 3 8 7"/><path class="f" d="M46 31c-7-3-13-1-17 4 5 3 9 4 13 3zM71 58c5 5 5 11 2 16-5-3-8-7-9-12z"/><path d="M58 85c6-5 11 4 17 0s7 0 11 1M14 25c4-3 7 3 11 0M12 35c3-2 5 2 8 0"/>' },
  { id: 'plum', wish: 'brave', n: '매화', mean: '추위 속에서 먼저 피는 꽃',
    why: '눈이 남은 이른 봄에 가장 먼저 피어, 어려움을 이겨 내는 뜻으로 선비들이 아꼈습니다.',
    d: '<path d="M14 88c12-8 16-18 26-24 12-8 14-24 34-32M40 64c10 2 20 0 30 8M56 45c-2-10-8-16-16-20" stroke-width="5"/>@F40,24,10@F75,29,10@F72,73,10@F27,48,7<circle class="f" cx="55" cy="60" r="3.5"/><circle class="f" cx="60" cy="24" r="3.5"/>' },
  { id: 'mum', wish: 'brave', n: '국화', mean: '늦어도 기어이 피는 꿋꿋함',
    why: '다른 꽃이 지는 서리철에 홀로 피어, "오상고절"이라 부르며 굳은 뜻에 견주었습니다.',
    d: '@M50,38<path d="M50 62v27M50 80c-6-1-9-3-12-7M50 78c6-1 10-4 13-8"/><path class="f" d="M41 77c-10 2-18-2-22-11 11-3 19 1 22 11zM59 75c9 2 17-2 21-11-10-3-18 1-21 11z"/>' },
  { id: 'pine', wish: 'brave', n: '소나무', mean: '추울수록 드러나는 푸르름',
    why: '"날이 추워진 뒤에야 소나무와 잣나무가 늦게 시듦을 안다." 논어에 나오는 말입니다.',
    d: '<path d="M46 90c2-13-6-18-1-30 4-10 12-14 9-32M45 62c-8-2-13-6-17-11M50 52c8 0 14-3 19-8" stroke-width="6"/><path class="f" d="M32 31c0-12 9-18 21-18s21 6 21 18c-7-4-12-3-21-1-9-2-14-3-21 1zM9 54c0-10 7-15 17-15s17 5 17 15c-6-3-10-3-17-1-7-2-11-2-17 1zM57 49c0-10 7-15 17-15s17 5 17 15c-6-3-10-3-17-1-7-2-11-2-17 1z"/><path class="r" d="M53 28V18M45 27l-4-7M61 27l4-7M26 51v-8M74 46v-8"/><path d="M22 90h56"/>' },
  // ── 복 ──
  { id: 'bat', wish: 'luck', n: '박쥐', mean: '소리까지 닮은 복',
    why: '박쥐를 뜻하는 복(蝠)과 복 복(福)의 소리가 같아, 베갯모와 가구에 복을 빌며 새겼습니다.',
    d: '<path class="f" d="M50 34l5-7 2 8c4 2 5 5 5 8 8-10 18-15 29-15-5 6-6 12-4 19-6-2-11 0-14 6-5-3-10-2-13 3-2 7-5 13-10 18-5-5-8-11-10-18-3-5-8-6-13-3-3-6-8-8-14-6 2-7 1-13-4-19 11 0 21 5 29 15 0-3 1-6 5-8l2-8z"/><circle cx="46" cy="41" r="1.8" fill="#D3352E" stroke="none"/><circle cx="54" cy="41" r="1.8" fill="#D3352E" stroke="none"/><path class="r" d="M66 44c4 0 7 3 8 8M34 44c-4 0-7 3-8 8"/><path d="M37 83c3-6 9-6 13 0 4-6 10-6 13 0" stroke-width="3.5"/>' },
  { id: 'peony', wish: 'luck', n: '모란', mean: '넉넉하고 풍성한 날',
    why: '꽃 가운데 왕이라 불리며 부귀를 뜻해, 혼례 병풍에 빠지지 않았습니다.',
    d: '@P50,42<path d="M50 70v20"/><path class="f" d="M47 84c-11 2-20-3-25-13 12-2 21 3 25 13zM53 84c11 2 20-3 25-13-12-2-21 3-25 13z"/>' },
  { id: 'pomegranate', wish: 'luck', n: '석류', mean: '알알이 들어찬 풍요',
    why: '한 껍질 속에 씨앗이 가득해, 옛 그림과 자수에 풍요와 다복의 뜻으로 담았습니다.',
    d: '<path class="f" d="M43 24l-6-11 9 4 4-7 4 7 9-4-6 11c17 4 27 16 27 31 0 18-14 30-34 30S16 73 16 55c0-15 10-27 27-31z"/><path d="M50 33c15 7 20 17 18 27-2 9-9 15-18 17-9-2-16-8-18-17-2-10 3-20 18-27z" fill="#D3352E" stroke="none"/>@S50,43@S42,52@S50,54@S58,52@S39,62@S47,65@S55,64@S62,61' },
  { id: 'magpie', wish: 'luck', n: '까치', mean: '반가운 소식이 오는 아침',
    why: '아침에 까치가 울면 반가운 손님이 온다고 했고, 새해 그림에도 기쁜 소식으로 그렸습니다.',
    d: '<path class="f" d="M24 32c3-9 13-13 21-8 5 3 7 8 10 13 5 8 12 13 19 19l14 19c-12-3-22-7-30-13-14 3-26-2-30-14-2-6 1-10 0-14l-14-1z"/><circle cx="35" cy="30" r="2.4" fill="#D3352E" stroke="none"/><path class="r" d="M45 40c2 9 9 15 21 18M40 46c2 7 8 11 15 12"/><path d="M42 64v11M50 65v10M12 78c18-5 40 2 62-2M28 77c-2 6-6 9-11 10M60 78c3 4 7 6 12 7" />' },
  // ── 인연 ──
  { id: 'goose', wish: 'tie', n: '기러기', mean: '끝까지 지키는 믿음',
    why: '한번 맺은 짝을 지킨다고 여겨, 전통 혼례에서 신랑이 나무 기러기를 드렸습니다.',
    d: '<path class="f" d="M17 45c2-5 8-7 13-4 5 4 10 5 17 5 2-14 10-24 24-29-1 9-3 14-6 19 5-1 9-1 13 1-5 5-9 8-14 11 7 1 12 4 17 9-10 3-19 4-27 2-10 4-22 2-29-9l-9 1z"/><circle cx="25" cy="44" r="1.8" fill="#D3352E" stroke="none"/><path class="r" d="M50 45c5 2 9 2 14 1M55 37c3 1 6 1 9 0"/><path d="M28 74c4-5 7-5 10 0 3-5 6-5 10 0M52 83c3-4 6-4 9 0 3-4 6-4 9 0" stroke-width="3.5"/>' },
  { id: 'twintree', wish: 'tie', n: '연리지', mean: '따로 자라 하나로 이어진 가지',
    why: '뿌리가 다른 두 나무의 가지가 맞닿아 하나가 된 것으로, 깊은 정을 뜻합니다.',
    d: '<path d="M30 86c4-14 0-24 1-40M70 86c-4-14 0-24-1-40M31 62c10 0 10-10 19-10s9 10 19 10" stroke-width="6"/><circle class="f" cx="31" cy="33" r="13"/><circle class="f" cx="69" cy="33" r="13"/><circle class="f" cx="50" cy="24" r="12"/><path class="r" d="M31 45V32M69 45V32M31 38l-5-5M31 36l5-5M69 38l-5-5M69 36l5-5"/><path d="M22 87h56"/>' },
  { id: 'knot', wish: 'tie', n: '매듭', mean: '끊이지 않고 이어지는 사이',
    why: '한 가닥 끈이 처음도 끝도 없이 이어진 모양이라, 오래가는 인연과 장수를 빌었습니다.',
    d: '<g transform="rotate(45 50 44)"><path d="M36 30h28v28H36zM36 44h28M50 30v28M36 37c-11 0-11-14 0-14 0-11 14-11 14 0M64 51c11 0 11 14 0 14 0 11-14 11-14 0M64 37c11 0 11-14 0-14 0-11-14-11-14 0M36 51c-11 0-11 14 0 14 0 11 14 11 14 0"/></g><path d="M50 74v6M45 82v9M50 82v10M55 82v9"/>' },
  { id: 'orchid', wish: 'tie', n: '난초', mean: '향기로 남는 벗',
    why: '"마음을 같이하는 말은 그 향기가 난초와 같다." 주역에 나오는 벗 사이의 말입니다.',
    d: '<path d="M47 86c-2-22-10-38-26-46M50 86c-2-28 4-50 24-62M53 86c2-16 10-28 27-32M44 86c-4-11-11-18-21-21M50 84c0-16-4-30-7-41" stroke-width="4.5"/><path class="f" d="M43 41c-9-1-14-6-15-14 9 0 14 5 15 14zM43 41c-4-9-2-16 5-21 5 8 3 15-5 21zM43 41c4-7 10-10 18-8-3 8-9 11-18 8z"/><path d="M34 87h32"/>' },
];

const ring = (n, f) => Array.from({ length: n }, (_, i) => f((360 / n) * i)).join('');
const RED = `fill="${INK}" stroke="none"`;
/** 되풀이되는 꽃잎과 씨앗을 풀어 그린다 */
function expand(d) {
  return d
    .replace(/@F([\d.]+),([\d.]+),([\d.]+)/g, (_, x, y, r) => `<g transform="translate(${x} ${y})">${ring(5, (a) => `<circle class="f" transform="rotate(${a})" cy="${-r * 0.62}" r="${r * 0.52}"/>`)}<circle r="${r * 0.3}" ${RED}/></g>`)
    .replace(/@M([\d.]+),([\d.]+)/g, (_, x, y) => `<g transform="translate(${x} ${y})">${ring(14, (a) => `<ellipse class="f" transform="rotate(${a})" cy="-18" rx="3.1" ry="9"/>`)}${ring(9, (a) => `<ellipse class="f" transform="rotate(${a + 12})" cy="-7.5" rx="1.9" ry="4"/>`)}<circle class="f" r="2.6"/></g>`)
    .replace(/@P([\d.]+),([\d.]+)/g, (_, x, y) => `<g transform="translate(${x} ${y})">${ring(8, (a) => `<circle class="f" transform="rotate(${a})" cy="-19" r="9.5"/>`)}<circle r="19" ${RED}/>${ring(6, (a) => `<circle class="f" transform="rotate(${a + 20})" cy="-10.5" r="6"/>`)}<circle r="8.5" ${RED}/><circle class="f" r="5"/></g>`)
    .replace(/@S([\d.]+),([\d.]+)/g, (_, x, y) => `<ellipse class="f" cx="${x}" cy="${y}" rx="3" ry="4"/>`);
}

/** 찍힌 도장 그림(붉은 바탕에 무늬를 새긴 백문 도장) */
export function sealSvg(seal) {
  const wish = WISHES.find((w) => w.id === seal.wish);
  return `<svg class="seal-print" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><g fill="${INK}">${wish.frame}</g><g class="seal-cut" transform="translate(50 50) scale(.86) translate(-50 -50)" fill="none" stroke="${CUT}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">${expand(seal.d)
    .replaceAll('class="f"', `fill="${CUT}" stroke="none"`)
    .replaceAll('class="r"', `stroke="${INK}" stroke-width="2.6"`)}</g></svg>`;
}
/** 아직 비어 있는 자리(테두리만) */
export function blankSvg(wishId) {
  const wish = WISHES.find((w) => w.id === wishId);
  return `<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="5" stroke-dasharray="9 8">${wish.frame}</g></svg>`;
}
