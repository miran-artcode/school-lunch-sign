// 밥알이(밥 캐릭터) 그림과, 한 달 동안 자라며 받는 선물 그림.
/** 밥 캐릭터 밥알이. 밥알로만 된 몸에 손발, 웃는 얼굴, "맛있게 드세요" 말풍선 */
const svg = (inner, held) => `<svg class="rice-svg" viewBox="-4 14 178 156" aria-hidden="true" focusable="false">
  <ellipse class="rice-shadow" cx="85" cy="160" rx="46" ry="6"/>
  <g class="rice-feet">
    <ellipse cx="65" cy="150" rx="14" ry="8.5"/>
    <ellipse cx="105" cy="150" rx="14" ry="8.5"/>
  </g>
  <g class="rice-bob">
    <path class="rice-body" d="M85 26c-9 0-13 6-19 8-8 2-13 6-16 13-3 6-9 9-12 16-3 7-1 12-4 19-4 9-6 17-4 27 3 22 24 37 55 37s52-15 55-37c2-10 0-18-4-27-3-7-1-12-4-19-3-7-9-10-12-16-3-7-8-11-16-13-6-2-10-8-19-8z"/>
    <g class="rice-grains">
      <ellipse cx="66" cy="50" rx="5" ry="2.6" transform="rotate(-30 66 50)"/>
      <ellipse cx="98" cy="44" rx="5" ry="2.6" transform="rotate(20 98 44)"/>
      <ellipse cx="82" cy="36" rx="4.6" ry="2.4" transform="rotate(-8 82 36)"/>
      <ellipse cx="114" cy="62" rx="5" ry="2.6" transform="rotate(50 114 62)"/>
      <ellipse cx="52" cy="70" rx="5" ry="2.6" transform="rotate(-60 52 70)"/>
      <ellipse cx="122" cy="88" rx="5" ry="2.6" transform="rotate(80 122 88)"/>
      <ellipse cx="46" cy="96" rx="5" ry="2.6" transform="rotate(-80 46 96)"/>
      <ellipse cx="60" cy="130" rx="5" ry="2.6" transform="rotate(30 60 130)"/>
      <ellipse cx="110" cy="132" rx="5" ry="2.6" transform="rotate(-30 110 132)"/>
      <ellipse cx="86" cy="140" rx="5" ry="2.6" transform="rotate(5 86 140)"/>
      <ellipse cx="78" cy="60" rx="4.4" ry="2.3" transform="rotate(35 78 60)"/>
      <ellipse cx="96" cy="64" rx="4.4" ry="2.3" transform="rotate(-25 96 64)"/>
    </g>
    <g class="rice-arm rice-arm-l">
      <path class="rice-limb" d="M34 110c-8 4-13 9-17 16"/>
      <circle class="rice-hand" cx="15" cy="129" r="9"/>
    </g>
    <g class="rice-arm rice-arm-r">
      <path class="rice-limb" d="M136 100c8-5 14-12 18-22"/>
      <circle class="rice-hand" cx="156" cy="74" r="9"/>
    ${held}
    </g>
    <g class="rice-face">
      <ellipse class="rice-cheek" cx="56" cy="106" rx="9" ry="5.5"/>
      <ellipse class="rice-cheek" cx="114" cy="106" rx="9" ry="5.5"/>
      <g class="rice-eyes">
        <ellipse cx="68" cy="92" rx="4.6" ry="6"/>
        <ellipse cx="102" cy="92" rx="4.6" ry="6"/>
        <circle class="rice-shine" cx="69.6" cy="89.6" r="1.7"/>
        <circle class="rice-shine" cx="103.6" cy="89.6" r="1.7"/>
      </g>
      <path class="rice-mouth" d="M76 104c2 9 16 9 18 0z"/>
      <path class="rice-tongue" d="M80 108.5c2-2.6 8-2.6 10 0-2 2-8 2-10 0z"/>
    </g>
    <g class="rice-gifts">${inner}</g>
  </g>
</svg>`;


const L = 'stroke="#3B342E" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"';
/** 받는 차례대로. slot이 같으면 새 선물이 앞 선물을 대신한다(새싹 → 요리사 모자 → 왕관) */
export const GIFTS = [
  { n: '새싹', o: '을', slot: 'head', d: `<path d="M85 29V13" fill="none" ${L}/><path d="M85 15C74 16 67 10 66 0c11-1 18 5 19 15zM85 15c0-11 7-17 18-17 0 11-7 17-18 17z" fill="#7CC47F" ${L}/>` },
  { n: '나비넥타이', o: '를', slot: 'neck', d: `<path d="M85 127l-19-9c-3 6-3 13 0 19zM85 127l19-9c3 6 3 13 0 19z" fill="#E0554B" ${L}/><rect x="79" y="121" width="12" height="12" rx="4" fill="#C23F36" ${L}/>` },
  { n: '숟가락', o: '을', slot: 'hand', d: `<path d="M158 86L149 40" fill="none" stroke="#3B342E" stroke-width="9" stroke-linecap="round"/><path d="M158 86L149 40" fill="none" stroke="#D9DEE2" stroke-width="4" stroke-linecap="round"/><ellipse cx="146" cy="27" rx="10" ry="14" transform="rotate(-11 146 27)" fill="#D9DEE2" ${L}/><path d="M141 21c1-4 3-6 6-6" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/><circle cx="156" cy="74" r="9" fill="#fff" ${L}/>` },
  { n: '안경', o: '을', slot: 'eyes', d: `<g fill="rgba(190,225,245,.35)" ${L}><circle cx="67" cy="92" r="14"/><circle cx="103" cy="92" r="14"/><path d="M81 90c3-3 5-3 8 0M53 90l-12-4M117 90l12-4" fill="none"/></g>` },
  { n: '요리사 모자', o: '를', slot: 'head', d: `<path d="M60 38c-14-2-19-20-6-26 1-13 17-18 27-10 8-9 26-6 28 7 14 2 14 23 1 28z" fill="#fff" ${L}/><path d="M59 34c17 5 35 5 52 0v13c-17 5-35 5-52 0z" fill="#F3EFE6" ${L}/><path d="M74 26l-2-9M88 27V15M101 25l2-9" fill="none" stroke="#CFC7B8" stroke-width="2.6" stroke-linecap="round"/>` },
  { n: '목도리', o: '를', slot: 'neck', d: `<path d="M36 114c28 15 70 15 98 0l3 14c-31 17-73 17-104 0z" fill="#5B8FD6" ${L}/><path d="M104 130l15-4 7 27-15 4z" fill="#5B8FD6" ${L}/><path d="M55 122l-2 14M78 126v14M101 125l2 13M112 146l12-3" fill="none" stroke="#fff" stroke-width="4"/>` },
  { n: '금메달', o: '을', slot: 'medal', d: `<path d="M50 126l14 14 14-10" fill="none" stroke="#E0554B" stroke-width="5" stroke-linejoin="round"/><circle cx="64" cy="146" r="10" fill="#FFD34D" ${L}/><path d="M64 140.5l1.7 3.6 3.9.5-2.9 2.7.7 3.9-3.4-1.9-3.4 1.9.7-3.9-2.9-2.7 3.9-.5z" fill="#fff"/>` },
  { n: '왕관', o: '을', slot: 'head', d: `<path d="M56 38L50 5l18 13L85-3l17 21 18-13-6 33c-18 6-40 6-58 0z" fill="#FFD34D" ${L}/><circle cx="85" cy="28" r="4.500" fill="#E0554B"/><circle cx="67" cy="27" r="3.500" fill="#5B8FD6"/><circle cx="103" cy="27" r="3.500" fill="#5B8FD6"/><circle cx="85" cy="-4" r="4" fill="#fff" ${L}/>` },
];

/** 선물을 level개 받은 밥알이. 고정된 그림이라 사용자 입력이 섞이지 않는다. */
export function riceSvg(level = 0) {
  const worn = new Map();
  for (const g of GIFTS.slice(0, level)) worn.set(g.slot, g);
  const hand = worn.get('hand'); // 손에 든 것은 팔과 함께 흔들린다
  worn.delete('hand');
  return svg([...worn.values()].map((g) => g.d).join(''), hand ? hand.d : '');
}
