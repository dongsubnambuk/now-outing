// D1-2 시안 전용 일러스트. 직접 작성한 SVG 도형이다(외부 이미지·사진 없음).
// 실제 장소 사진이 아니다. 사진 사용권 확인 전까지 카테고리 오브젝트로 썸네일을 대신한다.
(function () {
  let n = 0;
  const uid = () => 'a' + (++n);
  const shadow = '<ellipse cx="32" cy="57" rx="17" ry="3.2" fill="#000" opacity=".13"/>';
  const hl = (x, y, rx, ry, r) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="#fff" opacity=".42" transform="rotate(${r || -20} ${x} ${y})"/>`;

  const A = {
    // 산책: 둥근 나무
    walk(i) {
      return `<defs>
        <radialGradient id="${i}c" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#9BE57E"/><stop offset=".6" stop-color="#3DB05A"/><stop offset="1" stop-color="#1F7F3E"/></radialGradient>
        <linearGradient id="${i}t" x1="0" x2="1"><stop offset="0" stop-color="#C28553"/><stop offset="1" stop-color="#83502C"/></linearGradient>
        <linearGradient id="${i}g" y1="0" y2="1"><stop offset="0" stop-color="#8EDB6F"/><stop offset="1" stop-color="#46A852"/></linearGradient></defs>
        ${shadow}<ellipse cx="32" cy="53" rx="20" ry="5.5" fill="url(#${i}g)"/>
        <rect x="29" y="33" width="6" height="20" rx="3" fill="url(#${i}t)"/>
        <circle cx="22.5" cy="30" r="10.5" fill="url(#${i}c)"/><circle cx="41.5" cy="30" r="10.5" fill="url(#${i}c)"/>
        <circle cx="32" cy="20" r="13" fill="url(#${i}c)"/>${hl(26, 14, 4.5, 2.6)}`;
    },
    // 체험: 도자기
    clay(i) {
      return `<defs>
        <radialGradient id="${i}b" cx=".35" cy=".35" r=".85"><stop offset="0" stop-color="#FFB98A"/><stop offset=".55" stop-color="#E4733F"/><stop offset="1" stop-color="#A9441C"/></radialGradient></defs>
        ${shadow}<path d="M21 21c-7 11-6.5 26 3 31.5 5 2.6 11 2.6 16 0C49.5 47 50 32 43 21Z" fill="url(#${i}b)"/>
        <path d="M18.6 37c8 3.4 18.8 3.4 26.8 0" stroke="#FFD9BD" stroke-width="2.2" fill="none" opacity=".75" stroke-linecap="round"/>
        <ellipse cx="32" cy="21" rx="12.5" ry="4" fill="#F08A55"/><ellipse cx="32" cy="21" rx="8.5" ry="2.4" fill="#7A2E10"/>
        ${hl(24, 33, 2.6, 7, -12)}`;
    },
    // 카페: 커피잔
    book(i) {
      return `<defs>
        <linearGradient id="${i}c" x1="0" x2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#D9D1C6"/></linearGradient>
        <radialGradient id="${i}k" cx=".4" cy=".4" r=".7"><stop offset="0" stop-color="#C8915F"/><stop offset="1" stop-color="#6A3A1C"/></radialGradient></defs>
        ${shadow}<ellipse cx="31" cy="51" rx="22" ry="5.4" fill="#D8CFC3"/><ellipse cx="31" cy="50" rx="18" ry="3.8" fill="#F3EEE8"/>
        <path d="M46 31.5c8.5-1 8.5 11-1.5 11" stroke="#D2C9BD" stroke-width="4" fill="none" stroke-linecap="round"/>
        <path d="M15 27h32c0 15-4.5 22-16 22S15 42 15 27Z" fill="url(#${i}c)"/>
        <ellipse cx="31" cy="27" rx="16" ry="4.2" fill="url(#${i}k)"/><ellipse cx="29" cy="26.6" rx="6" ry="1.6" fill="#E9C9A3" opacity=".8"/>
        <path d="M25 18c-2-3 2-4 0-7M33 18c-2-3 2-4 0-7" stroke="#A8968A" stroke-width="2" fill="none" stroke-linecap="round" opacity=".55"/>
        ${hl(20, 35, 1.8, 6, -8)}`;
    },
    // 놀거리: 조이스틱
    arcade(i) {
      return `<defs>
        <radialGradient id="${i}r" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#FF9C9C"/><stop offset=".55" stop-color="#F03C3C"/><stop offset="1" stop-color="#B3161E"/></radialGradient>
        <linearGradient id="${i}b" y1="0" y2="1"><stop offset="0" stop-color="#3FD0DE"/><stop offset="1" stop-color="#14808F"/></linearGradient></defs>
        ${shadow}<rect x="12" y="38" width="40" height="16" rx="7" fill="url(#${i}b)"/>
        <ellipse cx="32" cy="40" rx="17" ry="4.5" fill="#6BE2EC"/>
        <rect x="30" y="19" width="4" height="22" rx="2" fill="#2B3340"/>
        <circle cx="45" cy="46" r="3" fill="#FFD43B"/><circle cx="19" cy="46" r="3" fill="#FFD43B"/>
        <circle cx="32" cy="17" r="9.5" fill="url(#${i}r)"/>${hl(28.5, 13, 3.2, 2)}`;
    },
    // 행사: 야시장 천막
    market(i) {
      return `<defs>
        <linearGradient id="${i}t" y1="0" y2="1"><stop offset="0" stop-color="#FFD36B"/><stop offset="1" stop-color="#E99A1E"/></linearGradient>
        <clipPath id="${i}k"><path d="M9 27 32 11l23 16Z"/></clipPath></defs>
        ${shadow}<rect x="14" y="27" width="3" height="28" rx="1.5" fill="#9C6A3A"/><rect x="47" y="27" width="3" height="28" rx="1.5" fill="#9C6A3A"/>
        <g clip-path="url(#${i}k)"><rect x="0" y="0" width="64" height="30" fill="#F04E4E"/>
          <path d="M17 0h7L36 30h-7ZM33 0h7l12 30h-7ZM1 0h7l12 30h-7Z" fill="#FFF4EC"/></g>
        <path d="M9 27h46v3.5c-3.8 4-7.7 4-11.5 0-3.8 4-7.7 4-11.5 0-3.8 4-7.7 4-11.5 0-3.8 4-7.7 4-11.5 0Z" fill="#D93636"/>
        <rect x="13" y="40" width="38" height="14" rx="3" fill="url(#${i}t)"/>
        <circle cx="21" cy="40" r="3.5" fill="#FF7A59"/><circle cx="29" cy="39" r="3.5" fill="#7BCB5C"/><circle cx="37" cy="40" r="3.5" fill="#FFB84D"/>
        ${hl(22, 20, 3, 1.6, -35)}`;
    },
    // 노래방(빼고 싶어요 예시): 마이크
    karaoke(i) {
      return `<defs>
        <radialGradient id="${i}h" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".55" stop-color="#C5CCD6"/><stop offset="1" stop-color="#7D8794"/></radialGradient>
        <linearGradient id="${i}b" x1="0" x2="1"><stop offset="0" stop-color="#46505F"/><stop offset="1" stop-color="#181D25"/></linearGradient></defs>
        ${shadow}<path d="M26.5 30h11l-2.6 25h-5.8Z" fill="url(#${i}b)"/><rect x="25.5" y="28.5" width="13" height="4" rx="2" fill="#FF5A36"/>
        <circle cx="32" cy="18.5" r="11" fill="url(#${i}h)"/>
        <path d="M23 15.5h18M22 20.5h20M25 25h14M28 9.5v18M36 9.5v18" stroke="#8E98A5" stroke-width="1" opacity=".55"/>${hl(27.5, 13, 3.4, 2)}`;
    },
    // 전체 보기
    all(i) {
      return `${shadow}<rect x="13" y="13" width="17" height="17" rx="5.5" fill="#FF7A59"/><rect x="34" y="13" width="17" height="17" rx="5.5" fill="#3DB05A"/>
        <rect x="13" y="34" width="17" height="17" rx="5.5" fill="#33B7C6"/><rect x="34" y="34" width="17" height="17" rx="5.5" fill="#FFC23D"/>
        ${hl(19, 17, 3, 1.6)}${hl(40, 17, 3, 1.6)}`;
    },
  };
  A.walkKind = A.walk;

  // kind → art 키
  window.ART_KEY = { 공원: 'walk', 산책: 'walk', 체험: 'clay', 카페: 'book', 놀거리: 'arcade', 행사: 'market', 노래방: 'karaoke' };

  window.art = function (key, size, label) {
    const i = uid();
    const s = size || 56;
    const a = label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"';
    return `<svg class="art" width="${s}" height="${s}" viewBox="0 0 64 64" ${a}>${A[key](i)}</svg>`;
  };

  // 지도 자리표시: 실제 지도 SDK 미연동. 블록·도로·하천만 그린 추상 지도.
  window.mapArt = function (t) {
    const o = Object.assign({ bg: '#EDF0F3', block: '#E2E6EB', road: '#FFFFFF', main: '#FFFFFF', edge: '#D5DBE2', water: '#CFE3F2', park: '#D6EDD3' }, t || {});
    const blocks = [];
    for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) {
      const bx = x * 70 + 8 + (y % 2) * 14, by = y * 62 + 6;
      if ((x === 3 && y === 1) || (x === 4 && y === 1) || (x === 3 && y === 2)) continue;
      blocks.push(`<rect x="${bx}" y="${by}" width="52" height="44" rx="6" fill="${o.block}"/>`);
    }
    return `<svg class="mapsvg" viewBox="0 0 420 380" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="420" height="380" fill="${o.bg}"/>${blocks.join('')}
      <path d="M218 64h126v112h-60v-48h-66Z" fill="${o.park}" rx="8"/>
      <path d="M-10 318c90-26 160 22 250-4s140-30 190-14v90H-10Z" fill="${o.water}"/>
      <g fill="none" stroke-linecap="round">
        <path d="M-10 118 430 96M-10 238 430 216M120 -10 104 390M290 -10 312 390" stroke="${o.edge}" stroke-width="14"/>
        <path d="M-10 118 430 96M-10 238 430 216M120 -10 104 390M290 -10 312 390" stroke="${o.main}" stroke-width="10"/>
        <path d="M-10 54h440M-10 176h440M190 -10v400M40 -10v400M370 -10v400" stroke="${o.road}" stroke-width="4"/>
      </g></svg>`;
  };
})();
