// 프로토타입 전용 아이콘. 24px 그리드, stroke 1.75, round cap. 직접 작성한 기하 도형이다.
(function () {
  const P = {
    pin: '<path d="M12 21s-6.5-6.1-6.5-11a6.5 6.5 0 0 1 13 0c0 4.9-6.5 11-6.5 11Z"/><circle cx="12" cy="10" r="2.3"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    walk: '<circle cx="13" cy="4.5" r="1.6"/><path d="M10.5 21l1.8-5.5-2.3-2.5.8-4.5 3.2 2.7 2.5.8M10.8 8.5 7.5 10l-1 3.5M14.5 15.5l1.5 5.5"/>',
    bus: '<rect x="5" y="3.5" width="14" height="14" rx="2.5"/><path d="M5 11h14M8 20.5v-3M16 20.5v-3"/><circle cx="8.5" cy="14.3" r=".6"/><circle cx="15.5" cy="14.3" r=".6"/>',
    users: '<circle cx="9" cy="8.5" r="3"/><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5"/><circle cx="16.5" cy="9.5" r="2.4"/><path d="M15.5 14.3c2.6-.3 4.6 1.3 5 4.2"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    chevron: '<path d="m9 6 6 6-6 6"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    back: '<path d="M15 5 8 12l7 7"/>',
    map: '<path d="m3.5 6.5 5.5-2.5 6 2.5 5.5-2.5v13.5L15 20l-6-2.5-5.5 2.5Z"/><path d="M9 4v13.5M15 6.5V20"/>',
    list: '<path d="M8.5 6.5h12M8.5 12h12M8.5 17.5h12"/><circle cx="4.5" cy="6.5" r=".9"/><circle cx="4.5" cy="12" r=".9"/><circle cx="4.5" cy="17.5" r=".9"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    qr: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><path d="M14 14h2.5v2.5H14zM17.5 17.5H20V20h-2.5zM14 19.5h1M19.5 14v1"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    nav: '<path d="m4.5 11 15-6.5-6.5 15-1.8-6.7Z"/>',
    alert: '<path d="M12 4 2.8 19.5h18.4Z"/><path d="M12 10v4.5M12 17.2v.3"/>',
    lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>',
    slash: '<circle cx="12" cy="12" r="8.5"/><path d="m6 6 12 12"/>',
    refresh: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4h-4"/>',
  };
  window.icon = function (name, size, label) {
    const s = size || 20;
    const a = label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"';
    return `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" ${a}>${P[name]}</svg>`;
  };
  // 지도 자리표시: 실제 지도 SDK 미연동. 도로·하천 형태만 그린 추상 지도.
  window.mapSketch = function (opts) {
    const o = Object.assign({ road: "#d9dcd6", water: "#cfe0ea", park: "#d8e8d3", bg: "#eef0ec" }, opts || {});
    return `<svg class="mapsvg" viewBox="0 0 390 320" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="390" height="320" fill="${o.bg}"/>
      <path d="M-10 262 C80 236 150 288 240 262 S360 230 400 244 L400 330 L-10 330Z" fill="${o.water}"/>
      <path d="M210 120 l70 -10 l40 60 l-60 40 l-60 -20Z" fill="${o.park}"/>
      <g stroke="${o.road}" stroke-width="9" fill="none" stroke-linecap="round">
        <path d="M-10 70 L400 110"/><path d="M60 -10 L120 330"/><path d="M-10 190 L400 160"/>
        <path d="M250 -10 L300 330"/>
      </g>
      <g stroke="${o.road}" stroke-width="4" fill="none">
        <path d="M0 130 L180 140 L200 230"/><path d="M150 20 L330 60"/><path d="M330 120 L370 220"/>
      </g>
    </svg>`;
  };
})();
