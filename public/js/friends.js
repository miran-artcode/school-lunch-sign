// 반찬 친구들(밥알이와 같은 선과 표정)과 카드 그림, 칠판 낙서.
// 모두 이 파일에 적힌 고정된 그림이라 인터넷이 끊겨도 나오고, 사용자 입력이 섞이지 않는다.

const INK = '#3B342E';
const L = `stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"`;
const T = `stroke="${INK}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"`;

const MOUTHS = {
  smile: (x, y) => `<path d="M${x - 6} ${y}c1.500 7 10.500 7 12 0z" fill="#B8443C" ${T}/>`,
  cat: (x, y) => `<path d="M${x - 7} ${y}c1 4 6 4 7 0 1 4 6 4 7 0" fill="none" ${T}/>`,
  oh: (x, y) => `<ellipse cx="${x}" cy="${y + 3}" rx="3.400" ry="4.200" fill="#B8443C" ${T}/>`,
  line: (x, y) => `<path d="M${x - 5} ${y + 1}c2.500 3.500 7.500 3.500 10 0" fill="none" ${T}/>`,
};
/** 얼굴: 눈, 볼, 입. w는 눈 사이 간격의 절반 */
const face = (x, y, w = 11, m = 'smile', cheek = '#FF9C90') => `<g class="pal-face">
  <ellipse cx="${x - w - 8}" cy="${y + 7}" rx="5" ry="3.200" fill="${cheek}" opacity=".85"/><ellipse cx="${x + w + 8}" cy="${y + 7}" rx="5" ry="3.200" fill="${cheek}" opacity=".85"/>
  <g class="pal-eyes"><ellipse cx="${x - w}" cy="${y}" rx="3.300" ry="4.300" fill="#2A2420"/><ellipse cx="${x + w}" cy="${y}" rx="3.300" ry="4.300" fill="#2A2420"/>
  <circle cx="${x - w + 1.2}" cy="${y - 1.7}" r="1.200" fill="#fff"/><circle cx="${x + w + 1.2}" cy="${y - 1.7}" r="1.200" fill="#fff"/></g>
  ${MOUTHS[m](x, y + 6)}</g>`;
const feet = (c, a = 47, b = 73) => `<ellipse cx="${a}" cy="106" rx="8" ry="5" fill="${c}" ${L}/><ellipse cx="${b}" cy="106" rx="8" ry="5" fill="${c}" ${L}/>`;
const arms = (x1, x2, y) => `<path d="M${x1} ${y}c-6 1-10 5-11 11M${x2} ${y}c6-2 10-7 10-13" fill="none" ${L}/>`;

/** n: 이름, w: 무슨 반찬인지, say: 톡 건드리면 하는 말, d: 그림(0 0 120 120) */
export const FRIENDS = [
  { n: '노른이', w: '계란프라이', say: '반숙이 좋아요, 완숙이 좋아요?', d: `${feet('#FFC83D')}
    <path d="M58 20c15-7 29 1 34 12 13 3 20 16 14 28 5 15-6 27-20 27-8 13-29 16-40 8-15 5-32-4-31-19-12-9-10-26 3-31 2-16 22-31 40-25z" fill="#fff" ${L}/>
    <path d="M24 74c2 10 12 14 22 11 10 8 28 6 36-5 9 0 17-5 20-13" fill="none" stroke="#E9E4D8" stroke-width="4" stroke-linecap="round"/>
    <circle cx="61" cy="57" r="27" fill="#FFC83D" ${L}/><path d="M42 48c2-6 7-10 13-12" fill="none" stroke="#FFF0BC" stroke-width="4.500" stroke-linecap="round"/>${face(61, 57)}` },
  { n: '깍둑이', w: '깍두기', say: '각 잡고 드세요!', d: `${feet('#E2664C', 42, 66)}${arms(22, 96, 68)}
    <path d="M22 44l15-16h60L82 44z" fill="#FBA68C" ${L}/><path d="M82 44l15-16v55l-15 20z" fill="#D8563E" ${L}/><path d="M22 44h60v59H27c-3 0-5-2-5-5z" fill="#F47F63" ${L}/>
    <g fill="#C23B28"><circle cx="33" cy="54" r="2.200"/><circle cx="72" cy="52" r="1.800"/><circle cx="30" cy="93" r="1.800"/><circle cx="74" cy="92" r="2.400"/><circle cx="54" cy="35" r="1.800"/><circle cx="90" cy="58" r="2"/><circle cx="89" cy="78" r="1.700"/></g>
    <path d="M62 38l9-4M40 37l5 2" stroke="#5FA84F" stroke-width="4.500" stroke-linecap="round"/>${face(52, 70)}` },
  { n: '말랑이', w: '두부', say: '간장 콕 찍어 주세요.', d: `${feet('#FFF6DF')}${arms(18, 102, 74)}
    <rect x="18" y="38" width="84" height="65" rx="13" fill="#FFF6DF" ${L}/><path d="M28 96h50" stroke="#EBDDB8" stroke-width="4" stroke-linecap="round"/>
    <path d="M18 51c0-8 5-13 13-13h58c8 0 13 5 13 13 0 6-3 9-7 9s-6-5-10-5-4 12-9 12-5-11-10-11-5 5-9 5-5-7-10-7-6 6-10 6-5-4-9-4c-6 0-10 1-10-5z" fill="#93512D" ${L}/>
    <path d="M30 46c2-2 6-3 9-3" stroke="#C98A5E" stroke-width="3.500" stroke-linecap="round"/>
    <g fill="#A7DB7D" stroke="#4F9147" stroke-width="2.600"><circle cx="52" cy="37" r="5"/><circle cx="66" cy="33" r="5"/><circle cx="77" cy="40" r="4"/></g>${face(60, 77, 12, 'cat')}` },
  { n: '바삭이', w: '새우튀김', say: '바삭! 하는 소리 들리죠?', d: `${feet('#F2694C')}${arms(33, 87, 72)}
    <path d="M60 36C48 32 36 24 36 7c12 0 20 6 24 15C64 13 72 7 84 7c0 17-12 25-24 29z" fill="#F2694C" ${L}/><path d="M46 15l9 12M74 15l-9 12" stroke="#FFA68F" stroke-width="3" stroke-linecap="round"/>
    <path d="M60 30c10 0 15 5 17 11 8 3 11 11 9 18 7 7 6 17 0 23-1 14-14 22-26 22s-25-8-26-22c-6-6-7-16 0-23-2-7 1-15 9-18 2-6 7-11 17-11z" fill="#F8BE62" ${L}/>
    <g stroke="#D88C2C" stroke-width="3" stroke-linecap="round" fill="none"><path d="M47 46l4-3M68 43l5 3M40 84l4 3M76 87l4-4M57 95l5 1M41 62l1-4"/></g><path d="M52 38c4-2 8-2 11-1" stroke="#FFE3AC" stroke-width="4" stroke-linecap="round" fill="none"/>${face(60, 67)}` },
  { n: '뽀글이', w: '브로콜리', say: '파마한 거 아니에요.', d: `${feet('#C6E596', 50, 70)}
    <path d="M44 66h32l3 34c-10 6-28 6-38 0z" fill="#C6E596" ${L}/><path d="M52 82v12M67 80v10" stroke="#9CC96A" stroke-width="3.500" stroke-linecap="round"/>
    <path d="M30 74C13 74 6 55 18 45 13 29 29 17 42 23c7-14 29-14 37 0 13-5 28 7 23 22 12 10 5 29-12 29-7 9-20 9-28 3-9 7-25 6-32-3z" fill="#62B65D" ${L}/>
    <g fill="none" stroke="#8FD586" stroke-width="4" stroke-linecap="round"><path d="M24 45c1-5 4-8 8-9M49 27c3-4 9-6 14-4M84 31c5 0 9 3 10 7"/></g><g fill="#478F45"><circle cx="38" cy="38" r="2.200"/><circle cx="72" cy="33" r="2.200"/><circle cx="90" cy="54" r="2.200"/><circle cx="27" cy="59" r="2.200"/></g>${face(60, 52, 12, 'cat')}` },
  { n: '문문이', w: '문어 비엔나', say: '다리는 여덟 개, 맞죠?', d: `
    <path d="M31 58c0-25 12-43 29-43s29 18 29 43c0 9 2 15 11 19 8 4 4 16-5 14-4-1-7-3-9-6 1 8 3 13 1 18-3 6-13 5-14-2l-2-10c-1 5-1 9-2 13-3 6-15 6-18 0-1-4-1-8-2-13l-2 10c-1 7-11 8-14 2-2-5 0-10 1-18-2 3-5 5-9 6-9 2-13-10-5-14 9-4 11-10 11-19z" fill="#F0705D" ${L}/>
    <path d="M42 40c2-8 7-14 13-16" fill="none" stroke="#FFB4A4" stroke-width="5" stroke-linecap="round"/><g stroke="#C94A3A" stroke-width="3" stroke-linecap="round"><path d="M66 27l8 6M73 25l1 9"/></g>${face(60, 59, 12, 'oh', '#FFB3A6')}` },
  { n: '콩콩이', w: '완두콩', say: '우리 셋은 늘 함께예요.', d: `${feet('#7DBE57')}
    <path d="M7 47c10-23 96-23 106 0 5 32-22 56-53 56S2 79 7 47z" fill="#6FB24B" ${L}/><path d="M7 47c-3-6-3-12 1-17" fill="none" ${L}/>
    <circle cx="29" cy="55" r="15" fill="#BDE58A" ${L}/><circle cx="91" cy="55" r="15" fill="#BDE58A" ${L}/><circle cx="60" cy="54" r="21" fill="#CBEE9B" ${L}/>
    <g fill="#2A2420"><circle cx="25" cy="54" r="2.200"/><circle cx="34" cy="54" r="2.200"/><circle cx="86" cy="54" r="2.200"/><circle cx="95" cy="54" r="2.200"/></g><path d="M27 59c1 2 4 2 5 0M88 59c1 2 4 2 5 0" fill="none" ${T}/>${face(60, 51, 8, 'smile', '#FFAF9C')}
    <path d="M7 50c16 27 90 27 106 0 4 31-22 53-53 53S3 81 7 50z" fill="#8ACB62" ${L}/><path d="M24 80c8 8 18 12 28 13" fill="none" stroke="#B9E892" stroke-width="4.500" stroke-linecap="round"/>` },
  { n: '돌돌이', w: '김밥', say: '꽁다리가 제일 맛있어요.', d: `${feet('#2F443B')}${arms(20, 100, 72)}
    <circle cx="60" cy="60" r="43" fill="#2F443B" ${L}/><path d="M26 45c4-10 12-18 22-21" fill="none" stroke="#5B7A6D" stroke-width="4" stroke-linecap="round"/><circle cx="60" cy="60" r="35" fill="#FFFDF4" stroke="${INK}" stroke-width="2.200"/>
    <g fill="#ECE6D6"><ellipse cx="34" cy="50" rx="3.500" ry="2" transform="rotate(-50 34 50)"/><ellipse cx="87" cy="52" rx="3.500" ry="2" transform="rotate(50 87 52)"/><ellipse cx="38" cy="81" rx="3.500" ry="2" transform="rotate(40 38 81)"/><ellipse cx="82" cy="82" rx="3.500" ry="2" transform="rotate(-40 82 82)"/><ellipse cx="60" cy="90" rx="3.500" ry="2"/></g>
    <g ${T}><rect x="45" y="32" width="13" height="13" rx="3" fill="#FFD34D"/><rect x="60" y="30" width="13" height="11" rx="3" fill="#F28C38"/><circle cx="54" cy="50" r="6" fill="#6DB562"/><rect x="62" y="43" width="14" height="11" rx="3" fill="#F39A95"/></g>${face(60, 69, 11, 'cat')}` },
  { n: '새콤이', w: '딸기', say: '후식 배는 따로 있죠?', d: `${feet('#F0524F')}${arms(27, 93, 62)}
    <path d="M60 105C37 98 18 73 22 50c3-17 22-21 38-15 16-6 35-2 38 15 4 23-15 48-38 55z" fill="#F0524F" ${L}/><path d="M30 58c-1-7 2-12 7-14" fill="none" stroke="#FF9E97" stroke-width="5" stroke-linecap="round"/>
    <g fill="#FFE08A"><ellipse cx="44" cy="51" rx="1.800" ry="2.800"/><ellipse cx="76" cy="51" rx="1.800" ry="2.800"/><ellipse cx="60" cy="53" rx="1.800" ry="2.800"/><ellipse cx="44" cy="88" rx="1.800" ry="2.800"/><ellipse cx="76" cy="88" rx="1.800" ry="2.800"/><ellipse cx="60" cy="94" rx="1.800" ry="2.800"/></g>
    <path d="M60 43c-7 6-18 6-27-1 7-1 11-4 13-8-6-1-11-4-13-9 9-2 17 0 22 5 0-8 2-14 5-19 3 5 5 11 5 19 5-5 13-7 22-5-2 5-7 8-13 9 2 4 6 7 13 8-9 7-20 7-27 1z" fill="#6CBC5E" ${L}/>${face(60, 69)}` },
  { n: '하양이', w: '우유', say: '흔들어서 드세요. 아, 저는 흰 우유예요.', d: `${feet('#8CC7F2')}${arms(29, 91, 72)}
    <path d="M41 28V13h38v15z" fill="#fff" ${L}/><path d="M29 47l12-19h38l12 19z" fill="#A9D8F7" ${L}/><path d="M48 21h24" stroke="#A9D8F7" stroke-width="4" stroke-linecap="round"/>
    <path d="M29 47h62v52c0 3-2 5-5 5H34c-3 0-5-2-5-5z" fill="#fff" ${L}/><path d="M30.500 84c8-6 14 5 22 0s14 5 21 0 11 2 16 0v15c0 2-1 3.500-3.500 3.500H34c-2 0-3.500-1-3.500-3.500z" fill="#8CC7F2"/><path d="M29 47h62M60 47V34" fill="none" ${T}/>${face(60, 65, 12)}` },
  { n: '만득이', w: '만두', say: '속이 꽉 찬 친구랍니다.', d: `${feet('#FFEBC6')}${arms(17, 103, 82)}
    <path d="M12 82c0-29 21-50 48-50s48 21 48 50c0 15-21 22-48 22S12 97 12 82z" fill="#FFF3DA" ${L}/><path d="M26 95c18 6 50 6 68 0" fill="none" stroke="#F1D9A8" stroke-width="4.500" stroke-linecap="round"/>
    <path d="M17 63c4-24 22-42 43-42s39 18 43 42c-7-1-9-8-14-8s-6 6-11 4-5-9-9-9-5 7-9 7-5-7-9-7-4 7-9 9-6-4-11-4-7 7-14 8z" fill="#F9DFAF" ${L}/><path d="M41 50c1-8 4-15 8-20M60 49V28M79 50c-1-8-4-15-8-20" fill="none" stroke="#DDB878" stroke-width="3.500" stroke-linecap="round"/>${face(60, 76, 13)}` },
  { n: '탱글이', w: '푸딩', say: '살살 놓아 주세요, 흔들려요!', d: `
    <path d="M36 44c-4 14-17 40-17 50 0 8 19 12 41 12s41-4 41-12c0-10-13-36-17-50z" fill="#FFDB7A" ${L}/><path d="M29 90c8 5 18 7 28 7" fill="none" stroke="#FFF0BC" stroke-width="5" stroke-linecap="round"/>
    <path d="M60 14c-1-6 3-10 9-11" fill="none" ${L}/><circle cx="60" cy="22" r="9" fill="#E5463F" ${L}/>
    <path d="M32 43c0-9 12-14 28-14s28 5 28 14c0 6 3 10 4 15 1 6-7 8-10 3-2-3-5-2-6 2-2 7-11 7-13 0-1-4-5-4-6 0-2 6-10 6-12 0-1-4-4-5-6-2-4 5-12 3-11-3s4-9 4-15z" fill="#A8592A" ${L}/><path d="M42 39c4-3 9-4 14-4" fill="none" stroke="#DB955F" stroke-width="4" stroke-linecap="round"/><path d="M56 18c1-1 2-2 4-2" stroke="#FF9F97" stroke-width="3" stroke-linecap="round"/>${face(60, 79, 13, 'cat')}` },
];
/** i번째 친구 그림. shade면 아직 못 만난 친구의 그림자 */
export const friendSvg = (i, shade = false) => `<svg class="pal-svg${shade ? ' shade' : ''}" viewBox="0 0 120 114" aria-hidden="true" focusable="false">${FRIENDS[i].d}</svg>`;

// ── 카드 그림(0 0 96 96) ──
const icon = (d) => `<svg class="fun-ico" viewBox="0 0 96 96" aria-hidden="true" focusable="false">${d}</svg>`;
export const ICONS = {
  cookie: icon(`<path d="M54 56l34 11-5 17-35-12z" fill="#fff" ${L}/><path d="M62 65l16 5M60 71l10 3" stroke="#D0675C" stroke-width="2.600" stroke-linecap="round"/>
    <path d="M9 53C5 29 27 9 50 13c24 4 38 26 32 45-3 10-15 11-20 3-5-9-14-11-22-6-5 13-29 13-31-2z" fill="#F4B45A" ${L}/><path d="M40 55c-3-15 2-29 14-41 1 14 4 28 9 40" fill="#E0983A" ${T}/><path d="M18 40c3-9 9-15 17-18" fill="none" stroke="#FFDFA3" stroke-width="5" stroke-linecap="round"/>
    <g fill="#2A2420"><ellipse cx="18" cy="48" rx="2.600" ry="3.400"/><ellipse cx="32" cy="46" rx="2.600" ry="3.400"/></g><path d="M22 53c1 3 6 3 7-1" fill="none" ${T}/>`),
  balance: icon(`<path d="M8 16h44c4 0 7 3 7 7v23c0 4-3 7-7 7H28L16 64V53H8c-3 0-5-3-5-7V23c0-4 2-7 5-7z" fill="#FFE07A" ${L}/><path d="M45 40h40c4 0 7 3 7 7v23c0 4-3 7-7 7h-5v11L68 77H45c-4 0-7-3-7-7V47c0-4 3-7 7-7z" fill="#9ED4F7" ${L}/>
    <g fill="#2A2420"><ellipse cx="22" cy="30" rx="2.600" ry="3.600"/><ellipse cx="38" cy="30" rx="2.600" ry="3.600"/><ellipse cx="57" cy="55" rx="2.600" ry="3.600"/><ellipse cx="73" cy="55" rx="2.600" ry="3.600"/></g><path d="M26 36c1 3 7 3 8 0" fill="none" ${T}/><path d="M61 64c1-3 7-3 8 0" fill="none" ${T}/>`),
  five: icon(`<path d="M41 5h14v11H41z" fill="#F2694C" ${L}/><path d="M74 20l8 8" ${L} fill="none"/><circle cx="48" cy="53" r="37" fill="#F6BE45" ${L}/><circle cx="48" cy="53" r="28" fill="#fff" stroke="${INK}" stroke-width="2.200"/>
    <path d="M48 29v5M72 53h-5M24 53h5" stroke="${INK}" stroke-width="3" stroke-linecap="round"/><path d="M48 25a28 28 0 0 1 24 14L48 53z" fill="#FFB3A6"/><path d="M48 53L65 42" stroke="#D3352E" stroke-width="4" stroke-linecap="round"/><circle cx="48" cy="53" r="3.500" fill="${INK}"/>
    <g fill="#2A2420"><ellipse cx="38" cy="60" rx="2.600" ry="3.400"/><ellipse cx="58" cy="60" rx="2.600" ry="3.400"/></g><path d="M43 67c2 4 8 4 10 0" fill="none" ${T}/>`),
  record: icon(`<path d="M20 10h56c4 0 6 2 6 6v66c0 4-2 6-6 6H20z" fill="#5B8FD6" ${L}/><path d="M26 16h50v66H26z" fill="#FFFDF4" ${T}/><path d="M14 24h12M14 40h12M14 56h12M14 72h12" ${L} fill="none"/>
    <g fill="none" stroke="#D3352E" stroke-width="3"><circle cx="41" cy="32" r="7"/><circle cx="62" cy="32" r="7"/><circle cx="41" cy="51" r="7"/></g><g fill="#D3352E"><circle cx="41" cy="32" r="2.400"/><circle cx="62" cy="32" r="2.400"/><circle cx="41" cy="51" r="2.400"/></g><circle cx="62" cy="51" r="7" fill="none" stroke="#C9CDC6" stroke-width="2.400" stroke-dasharray="3 3"/><path d="M36 69h30" stroke="#C9CDC6" stroke-width="3" stroke-linecap="round"/>`),
  medal: icon(`<path d="M26 4h18l10 30-16 8zM70 4H52L42 34l16 8z" fill="#E0554B" ${L}/><path d="M33 5l11 30M63 5L52 35" stroke="#FFB4A8" stroke-width="4" stroke-linecap="round"/><circle cx="48" cy="62" r="28" fill="#FFD34D" ${L}/><circle cx="48" cy="62" r="20" fill="#FFE68E" stroke="#D9A520" stroke-width="2.200"/>
    <g fill="#2A2420"><ellipse cx="41" cy="59" rx="2.600" ry="3.600"/><ellipse cx="55" cy="59" rx="2.600" ry="3.600"/></g><path d="M42 67c1 6 11 6 12 0z" fill="#B8443C" ${T}/><path d="M27 54c2-5 5-9 9-11" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>`),
  trophy: icon(`<path d="M24 20H9c0 18 7 27 20 28M72 20h15c0 18-7 27-20 28" fill="none" stroke="${INK}" stroke-width="9" stroke-linecap="round"/><path d="M24 20H9c0 18 7 27 20 28M72 20h15c0 18-7 27-20 28" fill="none" stroke="#FFD34D" stroke-width="4" stroke-linecap="round"/>
    <path d="M41 60h14l3 16H38z" fill="#E9B52F" ${L}/><path d="M28 76h40v13H28z" fill="#8A4B2A" ${L}/><path d="M22 9h52c1 30-6 53-26 53S21 39 22 9z" fill="#FFD34D" ${L}/><path d="M31 18c0 10 1 18 4 24" fill="none" stroke="#FFF3C4" stroke-width="5" stroke-linecap="round"/>
    <g fill="#2A2420"><ellipse cx="41" cy="30" rx="2.600" ry="3.600"/><ellipse cx="57" cy="30" rx="2.600" ry="3.600"/></g><path d="M43 38c1 6 11 6 12 0z" fill="#B8443C" ${T}/>`),
};
/** 엎어 놓은 밥그릇(친구 찾기) */
export const BOWL = `<svg viewBox="0 0 96 80" aria-hidden="true" focusable="false"><path d="M34 16V7h28v9z" fill="#E7EEF5" ${L}/><path d="M6 74c0-36 16-59 42-59s42 23 42 59z" fill="#fff" ${L}/><path d="M9 57c6-6 12 5 20 0s12 5 19 0 12 5 19 0 14 6 20 0c1 5 1.500 10 1.500 15.500H7.500C7.500 67 8 62 9 57z" fill="#7FB4E6"/><path d="M4 74h88" ${L}/><path d="M22 44c3-9 8-15 15-18" fill="none" stroke="#DCE6EF" stroke-width="5" stroke-linecap="round"/></svg>`;
/** 친구가 숨어 있는 도시락 칸(친구 잡기): 앞턱만 따로 그려 친구가 뒤에서 튀어나온다 */
export const POT = `<svg viewBox="0 0 96 40" aria-hidden="true" focusable="false"><path d="M5 5h86l-7 27c-1 3-3 5-6 5H18c-3 0-5-2-6-5z" fill="#E8604C" ${L}/><path d="M16 14l4 14" stroke="#FFAE9E" stroke-width="5" stroke-linecap="round"/><path d="M2 5h92" stroke="${INK}" stroke-width="7" stroke-linecap="round"/><path d="M3 5h90" stroke="#FFD9CF" stroke-width="2.500" stroke-linecap="round"/></svg>`;

// ── 칠판 낙서: 철마다 바뀌는 분필 그림(0 0 120 84) ──
const chalk = (d) => `<svg viewBox="0 0 120 84" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${d}</svg>`;
const flake = (x, y, r) => `<path d="M${x - r} ${y}h${2 * r}M${x - r / 2} ${y - r * 0.87}l${r} ${r * 1.74}M${x + r / 2} ${y - r * 0.87}l${-r} ${r * 1.74}"/>`;
const DOODLES = {
  winter: chalk(`<path d="M60 78c-14 0-21-8-21-17s8-17 21-17 21 8 21 17-7 17-21 17zM60 44c-9 0-14-5-14-12s6-13 14-13 14 6 14 13-5 12-14 12z"/><path d="M47 21c8-4 18-4 26 0M51 19l1-12c5-2 11-2 16 0l1 12"/><path d="M55 30v.1M65 30v.1M60 55v.1M60 64v.1" stroke-width="4.500"/><path d="M60 34l9 2-9 2M40 56l-14-9M27 55l1-7-7 0M80 56l14-9M93 55l-1-7 7 0"/><path d="M47 43c8 4 18 4 26 0l1 5c-9 4-19 4-28 0M66 49l3 9"/>${flake(16, 20, 8)}${flake(104, 24, 9)}${flake(100, 68, 6)}`),
  spring: chalk(`<path d="M6 70c22-4 36-14 46-30s28-26 58-28M52 40c12 6 24 6 36 2"/><g transform="translate(40 50)"><path d="M0-4c-5-7-1-12 0-12s5 5 0 12c5-6 11-5 12-4s0 6-8 7c7 2 8 7 7 8s-7 1-10-5c0 7-5 10-6 9s-3-6 2-10c-7 2-11-1-11-3s4-6 11-2z"/></g><g transform="translate(88 24) scale(1.150)"><path d="M0-4c-5-7-1-12 0-12s5 5 0 12c5-6 11-5 12-4s0 6-8 7c7 2 8 7 7 8s-7 1-10-5c0 7-5 10-6 9s-3-6 2-10c-7 2-11-1-11-3s4-6 11-2z"/></g><path d="M92 46c4-2 8 0 8 3s-4 5-8 3-3-5 0-6zM70 66c4-1 7 1 6 4s-5 3-7 1-2-4 1-5zM102 70c3-2 6 0 6 2s-4 4-6 2-2-3 0-4z"/>`),
  summer: chalk(`<path d="M14 40c4 24 24 38 48 36s40-20 40-42z"/><path d="M22 41c4 17 20 28 39 27s31-14 33-29"/><path d="M42 50l1 4M58 48l1 5M74 47l1 4M50 60l1 3M67 58l1 4" stroke-width="4"/><path d="M96 12a9 9 0 1 0 .1 0zM96 2v-1M96 32v3M82 17h-3M110 17h4M86 7l-2-2M106 7l2-2M86 28l-2 2M106 28l2 2"/>`),
  autumn: chalk(`<path d="M44 76c0-8-1-14-3-20-8 4-14 3-19-1 3-1 4-3 4-6-8 0-14-5-17-12 5 1 8 0 10-3-4-5-5-11-3-17 5 5 9 7 14 6 0-7 3-13 9-18 4 6 6 12 5 18 5 2 10 1 15-3 1 7-1 13-6 17 1 4 4 5 9 5-4 7-10 10-17 10 0 3 1 5 3 6-5 3-9 3-13 0"/><path d="M41 56c-1-12-1-24-2-36M41 46l-14-9M40 38l12-9"/><path d="M92 74c-13 0-18-10-14-20 3-7 9-9 14-16 5 7 11 9 14 16 4 10-1 20-14 20zM79 62c8 4 18 4 26 0"/>`),
};
export function doodleOf(date) {
  const m = Number(date.slice(5, 7));
  return DOODLES[m <= 2 || m === 12 ? 'winter' : m <= 5 ? 'spring' : m <= 8 ? 'summer' : 'autumn'];
}
